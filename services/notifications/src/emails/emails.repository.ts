import { Injectable } from '@nestjs/common';
import type { Language } from '@orkult/contracts/account-rules';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { choiceOf } from '../settings/email-choices.js';
import type { StaffEmailKind } from './staff-texts.js';
import type { EmailKind } from './texts.js';
import { addressHashOf } from './unsubscribe.js';

/** E-mails to people outside Orkult: the address may ask for no more of them. */
export const TO_ANYONE: ReadonlySet<AnyKind> = new Set([
  'invitation',
  'albumShared',
  'communityValidation',
]);

/** At most one e-mail an hour of each kind one may turn off. */
const LIMIT_MINUTES = 60;

type AnyKind = EmailKind | StaffEmailKind;

export type NewEmail = {
  kind: AnyKind;
  language: Language;
  recipient: string;
  userId: string | undefined;
  token: string | undefined;
  /** Who the e-mail is about, such as whoever asked to be a friend. */
  sender: Sender | { userId?: undefined; name: string } | undefined;
  /** Words the sender wrote, such as a teaser. */
  message?: string;
  expiresAt: Date;
};

export type Sender = { userId: string; name: string };

export type WaitingEmail = {
  eventId: string;
  kind: AnyKind;
  language: Language;
  recipient: string;
  userId: string | null;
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

  /**
   * Puts an e-mail in line, unless its person has left, turned that kind off or got one of that
   * kind in the last hour, or the address asked for no more. The same event twice makes one
   * e-mail, and two at once of the same kind make one too.
   */
  async add(eventId: string, email: NewEmail): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        `SELECT FROM emails WHERE event_id = $1
         UNION ALL SELECT FROM erased_users WHERE user_id IN ($2, $3)`,
        [eventId, email.userId ?? null, email.sender?.userId ?? null],
      );
      if (rowCount === 0 && (await mayGo(transaction, email))) {
        await insert(transaction, eventId, email);
      }
    });
  }

  /**
   * Hands the next e-mail to one worker only, and says whether there was one. The row stays
   * locked meanwhile: if the service falls, the lock goes with it and another worker takes over.
   */
  async withNext(attempt: (email: WaitingEmail) => Promise<Outcome>): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<WaitingEmail>(
        `SELECT event_id AS "eventId", kind, language, recipient, user_id::text AS "userId",
                token, attempts,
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

  /** Someone outside Orkult asked for no more e-mails at this address. */
  async block(addressHash: Buffer): Promise<void> {
    await this.pool.query(
      'INSERT INTO blocked_addresses (address_hash) VALUES ($1) ON CONFLICT DO NOTHING',
      [addressHash],
    );
  }

  /** The person left Orkult: nothing else is sent to them, nor about them. */
  async eraseOf(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      await transaction.query('DELETE FROM emails WHERE user_id = $1 OR sender_id = $1', [userId]);
      await transaction.query('DELETE FROM told_once WHERE user_id = $1 OR sender_id = $1', [
        userId,
      ]);
    });
  }

  /** Kafka keeps events for a week; after two, none of these can arrive again. */
  async forgetOld(): Promise<void> {
    await this.pool.query("DELETE FROM emails WHERE finished_at < now() - interval '14 days'");
    await this.pool.query("DELETE FROM notices WHERE made_at < now() - interval '14 days'");
    // Updates last 30 days: until then, a copy someone made before leaving is left out on reading.
    await this.pool.query("DELETE FROM erased_users WHERE erased_at < now() - interval '31 days'");
    await this.pool.query(
      "DELETE FROM email_limits WHERE last_at < now() - $1 * interval '1 minute'",
      [LIMIT_MINUTES],
    );
  }
}

async function mayGo(transaction: PoolClient, { kind, recipient, userId }: NewEmail) {
  if (TO_ANYONE.has(kind)) {
    const { rowCount } = await transaction.query(
      'SELECT FROM blocked_addresses WHERE address_hash = $1',
      [addressHashOf(recipient)],
    );
    return rowCount === 0;
  }
  const chosen = choiceOf(kind);
  if (!chosen || !userId) return true;
  const { rows } = await transaction.query<{ wanted: boolean }>(
    'SELECT wanted FROM email_choices WHERE user_id = $1 AND kind = $2',
    [userId, chosen.kind],
  );
  if (!(rows[0]?.wanted ?? chosen.wanted)) return false;
  // The row is locked until the end: a second e-mail of the kind waits, then finds it taken.
  const { rowCount } = await transaction.query(
    `INSERT INTO email_limits (user_id, kind, last_at) VALUES ($1, $2, now())
     ON CONFLICT (user_id, kind) DO UPDATE SET last_at = now()
     WHERE email_limits.last_at <= now() - $3 * interval '1 minute'`,
    [userId, kind, LIMIT_MINUTES],
  );
  return rowCount === 1;
}

async function insert(transaction: PoolClient, eventId: string, email: NewEmail) {
  const { kind, language, recipient, userId, token, sender, message, expiresAt } = email;
  await transaction.query(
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
