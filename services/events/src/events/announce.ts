import { type EventSummary, EventsAnnouncement } from '@orkult/contracts/events-announcements';
import { announce } from '@orkult/service-kit';
import type { PoolClient } from 'pg';
import { type EventRow, PRIVACY_OF } from './event-row.js';

/**
 * Tells the other services, in the same transaction that makes it true. Keyed by the event, so
 * what happens to one event reaches every reader in the order it happened.
 */
export async function announceEvent(
  transaction: PoolClient,
  eventId: string,
  announcement: NonNullable<EventsAnnouncement['announcement']>,
): Promise<void> {
  await announce(transaction, {
    topic: 'events',
    key: `event:${eventId}`,
    payload: EventsAnnouncement.encode({ announcement }).finish(),
  });
}

export function summaryOf(event: EventRow): EventSummary {
  return {
    eventId: event.id,
    ownerId: event.ownerId,
    title: event.title,
    privacy: PRIVACY_OF[event.privacy],
    date: event.date,
    time: event.time,
  };
}
