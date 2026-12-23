import { Injectable } from '@nestjs/common';
import { KnowsEmailAnswer } from '@orkult/contracts/accounts';
import { createToken, hashOf, inFuture, inTransaction, Limits } from '@orkult/service-kit';
import { Pool } from 'pg';
import { requestEmail } from '../emails/request-email.js';
import { ADDRESSES_GUESSED, EmailLimits } from '../limits/limits.js';
import { CONTACT_LINK_MS, NOTICE_MS } from '../secrets/lifetimes.js';

type Addresses = { email: string; contactEmail: string; language: string };

/**
 * The address the notices go to. It changes only once a link sent there was opened by the same
 * person, signed in; the address of the login never changes.
 */
@Injectable()
export class ContactService {
  constructor(
    private readonly pool: Pool,
    private readonly emails: EmailLimits,
    private readonly limits: Limits,
  ) {}

  /**
   * Sends a link to the new address, in the place of one still waiting. Going back to the address
   * already in use gives the change up, and the login's needs no proof: it was proven to sign up.
   */
  async request(userId: string, email: string, clientAddress: string): Promise<void> {
    const { rows } = await this.pool.query<Addresses>(
      `SELECT email, coalesce(contact_email, email) AS "contactEmail", language
       FROM users WHERE id = $1`,
      [userId],
    );
    const member = rows[0];
    if (!member) return;
    if (email === member.contactEmail || email === member.email) {
      await this.settle(userId, email);
      return;
    }

    await this.emails.count('contact', email, clientAddress);
    const { token, hash } = createToken();
    const expiresAt = inFuture(CONTACT_LINK_MS);
    await inTransaction(this.pool, async (transaction) => {
      // Someone leaving at this moment takes the request with them.
      const { rowCount } = await transaction.query(
        `INSERT INTO contact_changes (user_id, email, token_hash, expires_at)
         SELECT id, $2, $3, $4 FROM users WHERE id = $1 FOR SHARE
         ON CONFLICT (user_id) DO UPDATE SET email = excluded.email,
           token_hash = excluded.token_hash, expires_at = excluded.expires_at`,
        [userId, email, hash, expiresAt],
      );
      if (!rowCount) return;
      await requestEmail(transaction, {
        to: email,
        language: member.language,
        userId,
        expiresAt,
        email: { $case: 'confirmContact', value: { token } },
      });
    });
  }

  /** Works once, and only for whoever asked: a stranger who got the link by mistake changes nothing. */
  async confirm(userId: string, token: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      // The person's row comes first everywhere, so a request at the same moment waits in line.
      const { rows: before } = await transaction.query<{ address: string; language: string }>(
        `SELECT coalesce(contact_email, email) AS address, language FROM users
         WHERE id = $1 FOR UPDATE`,
        [userId],
      );
      const { rows } = await transaction.query<{ email: string }>(
        `DELETE FROM contact_changes
         WHERE user_id = $1 AND token_hash = $2 AND expires_at > now() RETURNING email`,
        [userId, hashOf(token)],
      );
      const [previous, change] = [before[0], rows[0]];
      if (!previous || !change) return false;
      await transaction.query('UPDATE users SET contact_email = $2 WHERE id = $1', [
        userId,
        change.email,
      ]);
      // Someone else at an open session could send the notices away: the old address hears of it.
      await requestEmail(transaction, {
        to: previous.address,
        language: previous.language,
        userId,
        expiresAt: inFuture(NOTICE_MS),
        email: { $case: 'contactChanged', value: {} },
      });
      return true;
    });
  }

  /** Whether the asker typed the address of this person's login or notices. */
  async knows(askerId: string, userId: string, email: string): Promise<KnowsEmailAnswer> {
    if (!(await this.limits.allows(ADDRESSES_GUESSED, askerId))) {
      return KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_TOO_MANY;
    }
    const { rowCount } = await this.pool.query(
      'SELECT FROM users WHERE id = $1 AND $2 IN (email, contact_email)',
      [userId, email],
    );
    return rowCount
      ? KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_YES
      : KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_NO;
  }

  /** An address already proven, in use from now on. */
  private async settle(userId: string, email: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await transaction.query('SELECT FROM users WHERE id = $1 FOR UPDATE', [userId]);
      await transaction.query('DELETE FROM contact_changes WHERE user_id = $1', [userId]);
      await transaction.query(
        'UPDATE users SET contact_email = NULL WHERE id = $1 AND email = $2',
        [userId, email],
      );
    });
  }
}
