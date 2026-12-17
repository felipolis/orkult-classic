import { Injectable } from '@nestjs/common';
import type { Language } from '@orkult/contracts/account-rules';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { requestEmail } from '../emails/request-email.js';
import { Limits, PASSWORDS_FROM_ANYWHERE, PASSWORDS_FROM_ONE_PLACE } from '../limits/limits.js';
import { inFuture, NOTICE_MS, PASSWORD_LINK_MS } from '../secrets/lifetimes.js';
import { createToken, hashOf } from '../secrets/token.js';
import { hashPassword } from './password.js';

type Member = { id: string; email: string; language: string };

@Injectable()
export class PasswordResetService {
  constructor(
    private readonly pool: Pool,
    private readonly limits: Limits,
  ) {}

  /**
   * Sends a link to the address, or a notice when it has no account. Either way there is one
   * e-mail, so the answer and the time it takes tell the caller nothing.
   */
  async request(email: string, language: Language, clientAddress: string): Promise<void> {
    await this.limits.countEmail('reset-password', email, clientAddress);

    await inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<Member>(
        'SELECT id, language FROM users WHERE email = $1',
        [email],
      );
      const member = rows[0];
      if (!member) {
        await requestEmail(transaction, {
          to: email,
          language,
          userId: undefined,
          expiresAt: inFuture(NOTICE_MS),
          email: { $case: 'noAccount', value: {} },
        });
        return;
      }

      const { token, hash } = createToken();
      const expiresAt = inFuture(PASSWORD_LINK_MS);
      await transaction.query(
        'INSERT INTO password_resets (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [hash, member.id, expiresAt],
      );
      await requestEmail(transaction, {
        to: email,
        language: member.language,
        userId: member.id,
        expiresAt,
        email: { $case: 'resetPassword', value: { token } },
      });
    });
  }

  /** Changes the password, closes every session and cancels the other links. Works once per link. */
  async reset(token: string, password: string, clientAddress: string): Promise<boolean> {
    const tokenHash = hashOf(token);
    const passwordHash = await hashPassword(password);

    const member = await inTransaction(this.pool, async (transaction) => {
      // The person's row comes first, so two links opened together wait in line.
      const { rows } = await transaction.query<Member>(
        `SELECT users.id, email, language FROM password_resets
         JOIN users ON users.id = user_id
         WHERE token_hash = $1 AND expires_at > now()
         FOR UPDATE OF users`,
        [tokenHash],
      );
      const member = rows[0];
      if (!member) return undefined;

      const cancelled = await transaction.query<{ token_hash: Buffer }>(
        'DELETE FROM password_resets WHERE user_id = $1 RETURNING token_hash',
        [member.id],
      );
      // Whoever was ahead in the line has already used this link.
      if (!cancelled.rows.some((link) => link.token_hash.equals(tokenHash))) return undefined;

      await transaction.query('UPDATE users SET password_hash = $2 WHERE id = $1', [
        member.id,
        passwordHash,
      ]);
      await transaction.query('DELETE FROM sessions WHERE user_id = $1', [member.id]);
      await requestEmail(transaction, {
        to: member.email,
        language: member.language,
        userId: member.id,
        expiresAt: inFuture(NOTICE_MS),
        email: { $case: 'passwordChanged', value: {} },
      });
      return member;
    });
    if (!member) return false;

    // Whoever forgot the password has probably been trying it.
    await this.limits.forget(PASSWORDS_FROM_ONE_PLACE, member.email, clientAddress);
    await this.limits.forget(PASSWORDS_FROM_ANYWHERE, member.email);
    return true;
  }
}
