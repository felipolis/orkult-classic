import type { Pool, PoolClient } from 'pg';
import { EVENT_COLUMNS, type EventRow, type GuestRow } from './event-row.js';

/**
 * The event, held for this transaction: "update" by whoever changes it, "share" by whoever
 * answers it, so an answer never lands on an event cancelled meanwhile.
 */
export async function lockEvent(
  transaction: PoolClient,
  eventId: string,
  hold: 'update' | 'share',
): Promise<EventRow | undefined> {
  const { rows } = await transaction.query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events e WHERE e.id = $1
     FOR ${hold === 'update' ? 'UPDATE' : 'SHARE'}`,
    [eventId],
  );
  return rows[0];
}

export async function readEvent(client: Pool | PoolClient, eventId: string) {
  const { rows } = await client.query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events e WHERE e.id = $1`,
    [eventId],
  );
  return rows[0];
}

export async function guestOf(
  client: Pool | PoolClient,
  eventId: string,
  userId: string,
): Promise<GuestRow | undefined> {
  const { rows } = await client.query<GuestRow>(
    `SELECT user_id::text AS "userId", answer FROM guests WHERE event_id = $1 AND user_id = $2`,
    [eventId, userId],
  );
  return rows[0];
}

/** The guests who are not saying no: whom a change or a cancellation is told to. */
export async function toldOf(transaction: PoolClient, eventId: string) {
  const { rows } = await transaction.query<GuestRow>(
    `SELECT user_id::text AS "userId", answer FROM guests
     WHERE event_id = $1 AND answer <> 'no' ORDER BY invited_at`,
    [eventId],
  );
  return {
    guestIds: rows.map(({ userId }) => userId),
    goingIds: rows.filter(({ answer }) => answer === 'yes').map(({ userId }) => userId),
  };
}

/** Who among these left Orkult. */
export async function erasedAmong(client: Pool | PoolClient, userIds: string[]) {
  if (userIds.length === 0) return new Set<string>();
  const { rows } = await client.query<{ id: string }>(
    'SELECT user_id::text AS id FROM erased_users WHERE user_id = ANY($1::bigint[])',
    [userIds],
  );
  return new Set(rows.map(({ id }) => id));
}
