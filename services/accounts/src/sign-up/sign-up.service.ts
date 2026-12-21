import { Injectable } from '@nestjs/common';
import type { Language } from '@orkult/contracts/account-rules';
import { ConfirmSignUpDenial, type OpenedSession } from '@orkult/contracts/accounts';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { requestEmail } from '../emails/request-email.js';
import { Limits, PASSWORDS_FROM_ONE_PLACE } from '../limits/limits.js';
import { hashPassword, isPasswordRight } from '../password/password.js';
import { inFuture, NOTICE_MS, SIGN_UP_LINK_MS } from '../secrets/lifetimes.js';
import { createToken, hashOf } from '../secrets/token.js';
import { SessionsService } from '../session/sessions.service.js';

@Injectable()
export class SignUpService {
  constructor(
    private readonly pool: Pool,
    private readonly limits: Limits,
    private readonly sessions: SessionsService,
  ) {}

  /**
   * Sends a link to the address, or a notice when it already has an account. The caller is
   * never told which: that would reveal who is on Orkult.
   */
  async signUp(
    email: string,
    password: string,
    language: Language,
    clientAddress: string,
  ): Promise<void> {
    await this.limits.countEmail('sign-up', email, clientAddress);
    const passwordHash = await hashPassword(password);

    await inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ id: string; language: string }>(
        'SELECT id, language FROM users WHERE email = $1',
        [email],
      );
      const member = rows[0];
      if (member) {
        await requestEmail(transaction, {
          to: email,
          language: member.language,
          userId: member.id,
          expiresAt: inFuture(NOTICE_MS),
          email: { $case: 'alreadyMember', value: {} },
        });
        return;
      }

      const { token, hash } = createToken();
      const expiresAt = inFuture(SIGN_UP_LINK_MS);
      await transaction.query(
        `INSERT INTO sign_ups (token_hash, email, password_hash, language, expires_at)
         VALUES ($1, $2, $3, $4, $5)`,
        [hash, email, passwordHash, language, expiresAt],
      );
      await requestEmail(transaction, {
        to: email,
        language,
        userId: undefined,
        expiresAt,
        email: { $case: 'confirmSignUp', value: { token } },
      });
    });
  }

  /**
   * Creates the account and opens its first session. The link proves the e-mail, and the
   * password proves that whoever opened it also made the request: someone else may have typed
   * this address. Opening the link again only opens another session.
   */
  async confirm(
    token: string,
    password: string,
    clientAddress: string,
  ): Promise<OpenedSession | ConfirmSignUpDenial> {
    const tokenHash = hashOf(token);
    if (!(await this.limits.allows(PASSWORDS_FROM_ONE_PLACE, tokenHash.toString('hex')))) {
      return ConfirmSignUpDenial.CONFIRM_SIGN_UP_DENIAL_TOO_MANY_ATTEMPTS;
    }
    const { rows } = await this.pool.query<{ email: string; passwordHash: string }>(
      `SELECT email, password_hash AS "passwordHash" FROM sign_ups
       WHERE token_hash = $1 AND expires_at > now()`,
      [tokenHash],
    );
    const signUp = rows[0];
    if (!signUp) return ConfirmSignUpDenial.CONFIRM_SIGN_UP_DENIAL_OLD_LINK;
    if (!(await isPasswordRight(password, signUp.passwordHash))) {
      return ConfirmSignUpDenial.CONFIRM_SIGN_UP_DENIAL_WRONG_PASSWORD;
    }

    const stillThere = await inTransaction(this.pool, async (transaction) => {
      // Holding the request makes an account being erased right now wait, or makes this wait for it.
      const { rowCount } = await transaction.query(
        'SELECT FROM sign_ups WHERE token_hash = $1 FOR UPDATE',
        [tokenHash],
      );
      await transaction.query(
        `INSERT INTO users (email, password_hash, language)
         SELECT email, password_hash, language FROM sign_ups WHERE token_hash = $1
         ON CONFLICT (email) DO NOTHING`,
        [tokenHash],
      );
      return rowCount === 1;
    });
    if (!stillThere) return ConfirmSignUpDenial.CONFIRM_SIGN_UP_DENIAL_OLD_LINK;

    // With another password, the account came from another request, or has changed it since.
    const session = await this.sessions.open(
      signUp.email,
      signUp.passwordHash,
      false,
      clientAddress,
    );
    return session ?? ConfirmSignUpDenial.CONFIRM_SIGN_UP_DENIAL_ALREADY_MEMBER;
  }
}
