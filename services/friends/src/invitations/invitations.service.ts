import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { mailboxOf } from '@orkult/contracts/account-rules';
import { INVITATIONS_PER_DAY } from '@orkult/contracts/people-rules';
import { inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { announceFriends } from '../events/announce.js';
import { lockPeopleStillHere } from '../people/people.js';

/** How long an address waits before anyone may invite it again. */
export const DAYS_BETWEEN_INVITATIONS = 7;

@Injectable()
export class InvitationsService {
  constructor(private readonly pool: Pool) {}

  /**
   * Counts and announces in one transaction: two at once cannot both take the last one of the day.
   * Tells how many went. A mailbox invited by anyone this week gets nothing more, but the sender is
   * not told, so the form cannot be used to find out who was invited.
   */
  async invite(
    userId: string,
    emails: string[],
    language: string,
    message: string,
  ): Promise<number> {
    return inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, userId))) return 0;
      const { rows } = await transaction.query<{ sent: number }>(
        `INSERT INTO invitations (user_id, day, sent) VALUES ($1, current_date, 0)
         ON CONFLICT (user_id, day) DO UPDATE SET sent = invitations.sent RETURNING sent`,
        [userId],
      );
      const going = emails.slice(0, Math.max(0, INVITATIONS_PER_DAY - (rows[0]?.sent ?? 0)));
      await transaction.query(
        'UPDATE invitations SET sent = sent + $2 WHERE user_id = $1 AND day = current_date',
        [userId, going.length],
      );
      // Two people inviting the same addresses at once take them in the same order.
      for (const email of going.toSorted((a, b) => mailboxOf(a).localeCompare(mailboxOf(b)))) {
        await this.send(transaction, userId, email, language, message);
      }
      return going.length;
    });
  }

  private async send(
    transaction: PoolClient,
    userId: string,
    email: string,
    language: string,
    message: string,
  ): Promise<void> {
    const fresh = await transaction.query(
      `INSERT INTO invited_addresses (email_hash, invited_at) VALUES ($1, now())
         ON CONFLICT (email_hash) DO UPDATE SET invited_at = now()
         WHERE invited_addresses.invited_at < now() - $2 * interval '1 day'`,
      [createHash('sha256').update(mailboxOf(email)).digest(), DAYS_BETWEEN_INVITATIONS],
    );
    if (!fresh.rowCount) return;
    await announceFriends(transaction, userId, {
      $case: 'invited',
      value: { fromUserId: userId, email, language, message },
    });
  }
}
