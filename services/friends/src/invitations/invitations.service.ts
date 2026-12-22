import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { mailboxOf } from '@orkult/contracts/account-rules';
import { INVITATIONS_PER_DAY } from '@orkult/contracts/people-rules';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { announceFriends } from '../events/announce.js';
import { lockPeopleStillHere } from '../people/people.js';

/** How long an address waits before anyone may invite it again. */
export const DAYS_BETWEEN_INVITATIONS = 7;

@Injectable()
export class InvitationsService {
  constructor(private readonly pool: Pool) {}

  /**
   * Counts and announces in one transaction: two at once cannot both take the last one of the day.
   * A mailbox invited by anyone this week gets nothing more, but the sender is not told, so the
   * form cannot be used to find out who was invited.
   */
  async invite(userId: string, email: string, language: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, userId))) return false;
      const { rowCount } = await transaction.query(
        `INSERT INTO invitations (user_id, day, sent) VALUES ($1, current_date, 1)
         ON CONFLICT (user_id, day) DO UPDATE SET sent = invitations.sent + 1
         WHERE invitations.sent < $2`,
        [userId, INVITATIONS_PER_DAY],
      );
      if (!rowCount) return false;
      const fresh = await transaction.query(
        `INSERT INTO invited_addresses (email_hash, invited_at) VALUES ($1, now())
         ON CONFLICT (email_hash) DO UPDATE SET invited_at = now()
         WHERE invited_addresses.invited_at < now() - $2 * interval '1 day'`,
        [createHash('sha256').update(mailboxOf(email)).digest(), DAYS_BETWEEN_INVITATIONS],
      );
      if (!fresh.rowCount) return true;
      await announceFriends(transaction, userId, {
        $case: 'invited',
        value: { fromUserId: userId, email, language },
      });
      return true;
    });
  }
}
