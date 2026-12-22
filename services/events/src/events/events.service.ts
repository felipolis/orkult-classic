import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { EVENT_CHANGES_PER_DAY, EVENTS_PER_DAY } from '@orkult/contracts/event-rules';
import {
  DraftDenial,
  type EventDraft,
  type EventInWeek,
  type EventNews,
  type GetEventResponse,
  News,
} from '@orkult/contracts/events';
import { Flood, type FloodLimit, inTransaction, lockPeople, refuse } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { FriendsClient } from '../people/friends.client.js';
import { Geocoding } from '../places/geocoding.js';
import { announceEvent, summaryOf } from './announce.js';
import { checkDraft, type Draft } from './draft.js';
import {
  ANSWER_OF,
  EVENT_COLUMNS,
  type EventRow,
  type GuestRow,
  isOn,
  PAST,
  PRIVACY_OF,
  present,
  sees,
} from './event-row.js';
import { erasedAmong, guestOf, lockEvent, readEvent, toldOf } from './event-store.js';

/** The box of the home shows at most this many. */
const BOX_SIZE = 50;

const CHANGES: FloodLimit = {
  name: 'events:changes',
  times: EVENT_CHANGES_PER_DAY,
  everySeconds: 24 * 60 * 60,
};

/** An event's life: made, changed and cancelled by its owner; read as each viewer may. */
@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);

  constructor(
    private readonly pool: Pool,
    private readonly friends: FriendsClient,
    private readonly geocoding: Geocoding,
    private readonly flood: Flood,
  ) {}

  /** Friends invited at once are only friends of the owner whom neither ignores. */
  async create(
    ownerId: string,
    draft: EventDraft,
    guestIds: string[],
  ): Promise<string | DraftDenial> {
    const checked = await checkDraft(this.pool, draft);
    if (typeof checked !== 'object') return checked;
    const invited = await this.friends.closeFriends(
      ownerId,
      [...new Set(guestIds)].filter((id) => id !== ownerId),
    );
    const eventId = randomUUID();
    return inTransaction(this.pool, async (transaction) => {
      // Two events made at once take turns, so the day never passes its limit.
      await lockPeople(transaction, ownerId, ...invited);
      const erased = await erasedAmong(transaction, [ownerId, ...invited]);
      if (erased.has(ownerId)) refuse('the owner left Orkult');
      const { rows } = await transaction.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM events
         WHERE owner_id = $1 AND created_at > now() - interval '1 day'`,
        [ownerId],
      );
      if ((rows[0]?.count ?? 0) >= EVENTS_PER_DAY) return DraftDenial.DRAFT_DENIAL_TOO_MANY;
      await transaction.query(
        `INSERT INTO events (id, owner_id, title, privacy, starts_on, starts_at, time_zone,
           address, details, geo)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          eventId,
          ownerId,
          checked.title,
          checked.privacy,
          checked.date,
          checked.time,
          checked.timeZone,
          checked.address,
          checked.details,
          this.geocoding.firstState(checked.address),
        ],
      );
      const guests = invited.filter((id) => !erased.has(id));
      if (guests.length > 0) {
        await transaction.query(
          `INSERT INTO guests (event_id, user_id, answer, invited_by)
           SELECT $1, unnest($2::bigint[]), 'none', $3`,
          [eventId, guests, ownerId],
        );
        const event = (await readEvent(transaction, eventId)) ?? refuse('event gone');
        await announceEvent(transaction, eventId, {
          $case: 'invited',
          value: { event: summaryOf(event), guestIds: guests },
        });
      }
      return eventId;
    });
  }

  /**
   * Only while the event is on. A new address is looked up again; a change its guests should
   * know of is told to those who have not said no.
   */
  async edit(
    ownerId: string,
    eventId: string,
    draft: EventDraft,
  ): Promise<{ denial?: DraftDenial; refused: boolean }> {
    const checked = await checkDraft(this.pool, draft);
    if (typeof checked !== 'object') return { denial: checked, refused: false };
    return inTransaction(this.pool, async (transaction) => {
      const before = await lockEvent(transaction, eventId, 'update');
      if (!before || before.ownerId !== ownerId || !isOn(before)) return { refused: true };
      const told = toldChanges(before, checked);
      if (told && (await this.flood.tooFast(CHANGES, ownerId))) {
        return { denial: DraftDenial.DRAFT_DENIAL_TOO_MANY_CHANGES, refused: false };
      }
      const moved = before.address !== checked.address;
      await transaction.query(
        `UPDATE events SET title = $2, privacy = $3, starts_on = $4, starts_at = $5,
           time_zone = $6, address = $7, details = $8,
           geo = CASE WHEN $9 THEN $10 ELSE geo END,
           latitude = CASE WHEN $9 THEN NULL ELSE latitude END,
           longitude = CASE WHEN $9 THEN NULL ELSE longitude END,
           place_after = CASE WHEN $9 THEN now() ELSE place_after END,
           place_tries = CASE WHEN $9 THEN 0 ELSE place_tries END,
           changed_at = CASE WHEN $11 THEN now() ELSE changed_at END
         WHERE id = $1`,
        [
          eventId,
          checked.title,
          checked.privacy,
          checked.date,
          checked.time,
          checked.timeZone,
          checked.address,
          checked.details,
          moved,
          this.geocoding.firstState(checked.address),
          told,
        ],
      );
      if (told || before.privacy !== checked.privacy) {
        const after = (await readEvent(transaction, eventId)) ?? refuse('event gone');
        await announceEvent(transaction, eventId, {
          $case: 'changed',
          value: { event: summaryOf(after), ...(await toldOf(transaction, eventId)), told },
        });
      }
      return { refused: false };
    });
  }

  /** Nothing is deleted: the event stays, "cancelado", with its guests and photos. */
  async cancel(ownerId: string, eventId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const event = await lockEvent(transaction, eventId, 'update');
      if (!event || event.ownerId !== ownerId || !isOn(event)) return false;
      await this.cancelHeld(transaction, event);
      return true;
    });
  }

  /** The event is held already. Told to those who have not said no. */
  async cancelHeld(transaction: PoolClient, event: EventRow): Promise<void> {
    await transaction.query('UPDATE events SET cancelled_at = now() WHERE id = $1', [event.id]);
    await announceEvent(transaction, event.id, {
      $case: 'cancelled',
      value: {
        event: summaryOf({ ...event, cancelled: true }),
        ...(await toldOf(transaction, event.id)),
      },
    });
  }

  /** Opening an event's page takes what is new in it out of the viewer's box. */
  async get(viewerId: string, eventId: string, opened: boolean): Promise<GetEventResponse> {
    const event = await readEvent(this.pool, eventId);
    const guest = event && (await guestOf(this.pool, eventId, viewerId));
    if (!event || !sees(event, viewerId, guest)) {
      return { mayAnswer: false, mayJoin: false, mayAddPhotos: false };
    }
    const owner = viewerId === event.ownerId;
    const [{ rows: guests }, mayJoin] = await Promise.all([
      this.pool.query<GuestRow>(
        `SELECT user_id::text AS "userId", answer FROM guests
         WHERE event_id = $1 ORDER BY invited_at, user_id`,
        [eventId],
      ),
      !owner && !guest ? this.mayJoin(event, viewerId) : false,
      opened && this.markSeen(event, viewerId, guest),
    ]);
    return {
      event: present(event, guests),
      ...(guest ? { answer: ANSWER_OF[guest.answer] } : {}),
      mayAnswer: !!guest && isOn(event),
      mayJoin,
      mayAddPhotos: !event.cancelled && (owner || guest?.answer === 'yes'),
    };
  }

  /**
   * An open event takes whoever asks, while it is on, but not someone its owner ignores.
   * Without Amigos the page shows no button rather than no event.
   */
  private async mayJoin(event: EventRow, viewerId: string): Promise<boolean> {
    if (event.privacy !== 'open' || !isOn(event)) return false;
    try {
      return !(await this.friends.ownerIgnores(event.ownerId, viewerId));
    } catch {
      this.logger.warn(`No answer about ignoring, for event ${event.id}`);
      return false;
    }
  }

  private async markSeen(event: EventRow, viewerId: string, guest: GuestRow | undefined) {
    if (viewerId === event.ownerId) {
      await this.pool.query(
        `UPDATE events e SET owner_seen_at = now() WHERE e.id = $1 AND EXISTS
           (SELECT FROM guests g WHERE g.event_id = e.id AND g.answered_at > e.owner_seen_at)`,
        [event.id],
      );
    } else if (guest) {
      await this.pool.query(
        `UPDATE guests g SET seen_at = now() FROM events e
         WHERE g.event_id = $1 AND g.user_id = $2 AND e.id = g.event_id
           AND greatest(e.changed_at, e.cancelled_at) > coalesce(g.seen_at, g.invited_at)`,
        [event.id, viewerId],
      );
    }
  }

  /**
   * The person's events in the seven days from this one: those they own, and those they go or
   * might go to, as the viewer may know of them.
   */
  async week(viewerId: string, personId: string, from: string): Promise<EventInWeek[]> {
    const { rows } = await this.pool.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events e
       WHERE e.starts_on BETWEEN $3::date AND $3::date + 6
         AND (e.owner_id = $2 OR EXISTS (SELECT FROM guests g WHERE g.event_id = e.id
           AND g.user_id = $2 AND g.answer IN ('yes', 'maybe')))
         AND (e.privacy <> 'private' OR e.owner_id = $1 OR EXISTS
           (SELECT FROM guests g WHERE g.event_id = e.id AND g.user_id = $1))
       ORDER BY e.starts_on, e.starts_at NULLS FIRST, e.created_at`,
      [viewerId, personId, from],
    );
    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      date: row.date,
      time: row.time,
      privacy: PRIVACY_OF[row.privacy],
      cancelled: row.cancelled,
    }));
  }

  /**
   * Invitations not answered; answers to one's own events since one last opened them; changes
   * and cancellations of those one goes or might go to. Nothing about an event already past.
   */
  async box(userId: string): Promise<EventNews[]> {
    const { rows } = await this.pool.query<
      EventRow & { news: 'invited' | 'answers' | 'changed' | 'cancelled'; answers: number }
    >(
      `SELECT * FROM (
         SELECT ${EVENT_COLUMNS},
           CASE
             WHEN e.cancelled_at > coalesce(g.seen_at, g.invited_at) THEN 'cancelled'
             WHEN g.answer = 'none' THEN 'invited'
             ELSE 'changed'
           END AS news, 0 AS answers, e.starts_at
         FROM guests g JOIN events e ON e.id = g.event_id
         WHERE g.user_id = $1 AND NOT ${PAST} AND (
           (g.answer = 'none' AND e.cancelled_at IS NULL)
           OR (g.answer <> 'no' AND e.cancelled_at > coalesce(g.seen_at, g.invited_at))
           OR (g.answer IN ('yes', 'maybe') AND e.cancelled_at IS NULL
             AND e.changed_at > coalesce(g.seen_at, g.invited_at)))
         UNION ALL
         SELECT ${EVENT_COLUMNS}, 'answers', a.count, e.starts_at
         FROM events e
         JOIN LATERAL (SELECT count(*)::int AS count FROM guests
           WHERE event_id = e.id AND answered_at > e.owner_seen_at) a ON a.count > 0
         WHERE e.owner_id = $1 AND e.cancelled_at IS NULL AND NOT ${PAST}
       ) news
       ORDER BY date, starts_at NULLS FIRST, id LIMIT $2`,
      [userId, BOX_SIZE],
    );
    return rows.map((row) => ({
      eventId: row.id,
      title: row.title,
      ownerId: row.ownerId,
      date: row.date,
      time: row.time,
      news: NEWS_OF[row.news],
      answers: row.answers,
    }));
  }

  /** For Mídia: who sees the album of an event, and who adds photos to it. */
  async access(userId: string, eventId: string) {
    const event = await readEvent(this.pool, eventId);
    if (!event) return { ownerId: '', sees: false, adds: false };
    const guest = await guestOf(this.pool, eventId, userId);
    return {
      ownerId: event.ownerId,
      sees: sees(event, userId, guest),
      adds: !event.cancelled && (userId === event.ownerId || guest?.answer === 'yes'),
    };
  }
}

const NEWS_OF = {
  invited: News.NEWS_INVITED,
  answers: News.NEWS_ANSWERS,
  changed: News.NEWS_CHANGED,
  cancelled: News.NEWS_CANCELLED,
} as const;

/** What a guest should be told of: the title, when or where it is, and what it says. */
function toldChanges(before: EventRow, after: Draft): boolean {
  return (
    before.title !== after.title ||
    before.date !== after.date ||
    before.time !== (after.time ?? '') ||
    before.timeZone !== after.timeZone ||
    before.address !== after.address ||
    before.details !== after.details
  );
}
