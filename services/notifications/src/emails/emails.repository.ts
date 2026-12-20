import { Injectable } from '@nestjs/common';
import type { Language } from '@orkult/contracts/account-rules';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import type { EmailKind } from './texts.js';

export type NewEmail = {
  kind: EmailKind;
  language: Language;
  recipient: string;
  userId: string | undefined;
  token: string | undefined;
  /** Who the e-mail is about, such as whoever asked to be a friend. */
  sender: Sender | undefined;
  /** Words the sender wrote, such as a teaser. */
  message?: string;
  expiresAt: Date;
};

export type Sender = { userId: string; name: string };

export type WaitingEmail = {
  eventId: string;
  kind: EmailKind;
  language: Language;
  recipient: string;
  token: string | null;
  senderId: string | null;
  senderName: string | null;
  message: string | null;
  attempts: number;
  expired: boolean;
};

/** What became of an attempt: over, or to be tried again after a while. */
export type Outcome = { status: 'sent' | 'given up' } | { retryInMs: number };

@Injectable()
export class EmailsRepository {
  constructor(private readonly pool: Pool) {}

  /** Puts an e-mail in line, unless its person has left. The same event twice makes one e-mail. */
  async add(eventId: string, email: NewEmail): Promise<void> {
    const { kind, language, recipient, userId, token, sender, message, expiresAt } = email;
    await this.pool.query(
      `INSERT INTO emails (
         event_id, kind, language, recipient, user_id, token, sender_id, sender_name, message,
         expires_at
       )
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10
       WHERE NOT EXISTS (SELECT FROM erased_users WHERE user_id IN ($5, $7))
       ON CONFLICT DO NOTHING`,
      [
        eventId,
        kind,
        language,
        recipient,
        userId,
        token,
        sender?.userId,
        sender?.name,
        message,
        expiresAt,
      ],
    );
  }

  /**
   * Hands the next e-mail to one worker only, and says whether there was one. The row stays
   * locked meanwhile: if the service falls, the lock goes with it and another worker takes over.
   */
  async withNext(attempt: (email: WaitingEmail) => Promise<Outcome>): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<WaitingEmail>(
        `SELECT event_id AS "eventId", kind, language, recipient, token, attempts,
                sender_id::text AS "senderId", sender_name AS "senderName", message,
                expires_at <= now() AS expired
         FROM emails
         WHERE status = 'waiting' AND next_attempt_at <= now()
         ORDER BY next_attempt_at
         LIMIT 1
         FOR UPDATE SKIP LOCKED`,
      );
      const email = rows[0];
      if (!email) return false;

      const outcome = await attempt(email);
      if ('status' in outcome) {
        await transaction.query(
          `UPDATE emails
           SET status = $2, attempts = attempts + 1, finished_at = now(),
               recipient = NULL, user_id = NULL, token = NULL, sender_id = NULL, sender_name = NULL,
               message = NULL
           WHERE event_id = $1`,
          [email.eventId, outcome.status],
        );
      } else {
        await transaction.query(
          `UPDATE emails
           SET attempts = attempts + 1, next_attempt_at = now() + $2 * interval '1 millisecond'
           WHERE event_id = $1`,
          [email.eventId, outcome.retryInMs],
        );
      }
      return true;
    });
  }

  /** The person left Orkult: nothing else is sent to them, nor about them. */
  async eraseOf(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      await transaction.query('DELETE FROM emails WHERE user_id = $1 OR sender_id = $1', [userId]);
    });
  }

  /** Kafka keeps events for a week; after two, none of these can arrive again. */
  async forgetOld(): Promise<void> {
    await this.pool.query("DELETE FROM emails WHERE finished_at < now() - interval '14 days'");
    await this.pool.query("DELETE FROM erased_users WHERE erased_at < now() - interval '14 days'");
  }
}
