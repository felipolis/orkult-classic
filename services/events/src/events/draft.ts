import {
  DATE_PATTERN,
  MAX_EVENT_ADDRESS,
  MAX_EVENT_DETAILS,
  MAX_EVENT_TITLE,
  MOST_YEARS_AHEAD,
  TIME_PATTERN,
} from '@orkult/contracts/event-rules';
import { DraftDenial, type EventDraft } from '@orkult/contracts/events';
import { refuse } from '@orkult/service-kit';
import type { Pool, PoolClient } from 'pg';
import { PRIVACY_NAMES, type PrivacyName } from './event-row.js';

export type Draft = {
  title: string;
  privacy: PrivacyName;
  date: string;
  /** Null when the time was left out. */
  time: string | null;
  timeZone: string;
  address: string;
  details: string;
};

/**
 * The draft as it is kept, or why not. The day is checked where the event happens: what is
 * today there may be tomorrow, or yesterday, here. Postgres says which time zones exist, as it
 * is Postgres that reads them back on every page.
 */
export async function checkDraft(
  client: Pool | PoolClient,
  draft: EventDraft,
): Promise<Draft | DraftDenial> {
  const title = draft.title.trim();
  const address = draft.address.trim();
  const details = draft.details.replace(/\r\n/g, '\n').trim();
  const privacy = PRIVACY_NAMES.get(draft.privacy) ?? refuse('no such privacy');
  if (!title) return DraftDenial.DRAFT_DENIAL_NO_TITLE;
  if (
    title.length > MAX_EVENT_TITLE ||
    address.length > MAX_EVENT_ADDRESS ||
    details.length > MAX_EVENT_DETAILS
  ) {
    return DraftDenial.DRAFT_DENIAL_TOO_LONG;
  }
  if (!isRealDay(draft.date)) return DraftDenial.DRAFT_DENIAL_BAD_DATE;
  if (draft.time !== '' && !TIME_PATTERN.test(draft.time)) refuse('time not as HH:MM');
  if (draft.timeZone.length > 64) refuse('no such time zone');

  const { rows } = await client.query<{ today: string; last: string }>(
    `SELECT to_char((now() AT TIME ZONE name)::date, 'YYYY-MM-DD') AS today,
       to_char((now() AT TIME ZONE name)::date + make_interval(years => $2), 'YYYY-MM-DD') AS last
     FROM pg_timezone_names WHERE name = $1`,
    [draft.timeZone, MOST_YEARS_AHEAD],
  );
  const day = rows[0] ?? refuse('no such time zone');
  if (draft.date > day.last) return DraftDenial.DRAFT_DENIAL_BAD_DATE;
  if (draft.date < day.today) return DraftDenial.DRAFT_DENIAL_PAST;
  return {
    title,
    privacy,
    date: draft.date,
    time: draft.time || null,
    timeZone: draft.timeZone,
    address,
    details,
  };
}

/** A day of the calendar, written YYYY-MM-DD: not 2009-02-30. */
export function isRealDay(date: string): boolean {
  if (!DATE_PATTERN.test(date)) return false;
  const day = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(date);
}
