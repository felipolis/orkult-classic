import { type Event, GuestAnswer, Privacy } from '@orkult/contracts/events';
import { render } from '@orkult/formatting';

export type PrivacyName = 'open' | 'public' | 'private';
export type AnswerName = 'none' | 'yes' | 'maybe' | 'no';

export const PRIVACY_OF: Record<PrivacyName, Privacy> = {
  open: Privacy.PRIVACY_OPEN,
  public: Privacy.PRIVACY_PUBLIC,
  private: Privacy.PRIVACY_PRIVATE,
};

export const ANSWER_OF: Record<AnswerName, GuestAnswer> = {
  none: GuestAnswer.GUEST_ANSWER_NONE,
  yes: GuestAnswer.GUEST_ANSWER_YES,
  maybe: GuestAnswer.GUEST_ANSWER_MAYBE,
  no: GuestAnswer.GUEST_ANSWER_NO,
};

export const PRIVACY_NAMES = nameOf(PRIVACY_OF);
export const ANSWER_NAMES = nameOf(ANSWER_OF);

function nameOf<Name extends string>(values: Record<Name, number>): Map<number, Name> {
  return new Map(Object.entries(values).map(([name, value]) => [value as number, name as Name]));
}

export type EventRow = {
  id: string;
  ownerId: string;
  title: string;
  privacy: PrivacyName;
  date: string;
  time: string;
  timeZone: string;
  address: string;
  details: string;
  latitude: number | null;
  longitude: number | null;
  cancelled: boolean;
  /** Its day is over, where it happens. */
  past: boolean;
};

/** An event is past once its day is over in its own time zone. */
export const PAST = `((e.starts_on + 1)::timestamp AT TIME ZONE e.time_zone <= now())`;

export const EVENT_COLUMNS = `e.id, e.owner_id::text AS "ownerId", e.title, e.privacy,
  to_char(e.starts_on, 'YYYY-MM-DD') AS date, coalesce(to_char(e.starts_at, 'HH24:MI'), '') AS time,
  e.time_zone AS "timeZone", e.address, e.details, e.latitude, e.longitude,
  e.cancelled_at IS NOT NULL AS cancelled, ${PAST} AS past`;

export type GuestRow = { userId: string; answer: AnswerName };

/** Whoever may know the event exists: everyone, but for a private one its owner and guests. */
export function sees(event: EventRow, viewerId: string, guest: GuestRow | undefined): boolean {
  return event.privacy !== 'private' || viewerId === event.ownerId || guest !== undefined;
}

/** Answers close when the event is cancelled or past. */
export function isOn(event: EventRow): boolean {
  return !event.cancelled && !event.past;
}

export function present(event: EventRow, guests: GuestRow[]): Event {
  return {
    id: event.id,
    ownerId: event.ownerId,
    title: event.title,
    privacy: PRIVACY_OF[event.privacy],
    date: event.date,
    time: event.time,
    timeZone: event.timeZone,
    address: event.address,
    ...(event.latitude !== null && event.longitude !== null
      ? { place: { latitude: event.latitude, longitude: event.longitude } }
      : {}),
    // Typed by anyone: colors, styles and smileys, never HTML.
    detailsHtml: render(event.details, false),
    details: event.details,
    cancelled: event.cancelled,
    past: event.past,
    guests: [
      { userId: event.ownerId, answer: GuestAnswer.GUEST_ANSWER_YES },
      ...guests.map(({ userId, answer }) => ({ userId, answer: ANSWER_OF[answer] })),
    ],
  };
}
