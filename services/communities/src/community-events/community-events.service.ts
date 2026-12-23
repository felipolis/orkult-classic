import { randomUUIDv7 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ContentDenial, type Event, type EventView } from '@orkult/contracts/communities';
import {
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_TITLE_LENGTH,
  MAX_PLACE_LENGTH,
  PER_PAGE,
} from '@orkult/contracts/community-rules';
import { render } from '@orkult/formatting';
import { Flood, inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { moderates, placeOf, readDenial, writeDenial } from '../communities/place.js';
import { WRITES } from '../forum/writes-limit.js';

type EventRow = {
  id: string;
  communityId: string;
  authorId: string;
  title: string;
  description: string;
  place: string;
  startsAt: Date;
  createdAt: Date;
};

const EVENT_COLUMNS = `
  id::text, community_id::text AS "communityId", author_id::text AS "authorId", title,
  description, place, starts_at AS "startsAt", created_at AS "createdAt"`;

/** With HTML shown as formatting, where the community lets it. */
function eventOf(row: EventRow, htmlFormatting: boolean): Event {
  return {
    id: row.id,
    communityId: row.communityId,
    authorId: row.authorId,
    title: row.title,
    description: row.description,
    descriptionHtml: render(row.description, htmlFormatting),
    place: row.place,
    startsAt: row.startsAt.getTime(),
    createdAt: row.createdAt.getTime(),
  };
}

type EventFields = { title: string; description: string; place: string; startsAt: number };

/** The form as it is kept, or why it may not be. */
function trimmed(fields: EventFields): EventFields | ContentDenial {
  const title = fields.title.trim();
  const description = fields.description.trim();
  const place = fields.place.trim();
  if (!title) return ContentDenial.CONTENT_DENIAL_EMPTY;
  if (
    title.length > MAX_EVENT_TITLE_LENGTH ||
    description.length > MAX_EVENT_DESCRIPTION_LENGTH ||
    place.length > MAX_PLACE_LENGTH
  ) {
    return ContentDenial.CONTENT_DENIAL_TOO_LONG;
  }
  return { title, description, place, startsAt: fields.startsAt };
}

/** The events of a community: a date and a place, without a list of who goes. */
@Injectable()
export class CommunityEventsService {
  constructor(
    private readonly pool: Pool,
    private readonly flood: Flood,
  ) {}

  /** What has not started comes first, the nearest first; then the past, the latest first. */
  async list(
    communityId: string,
    viewerId: string,
    page: number,
    limit: number,
  ): Promise<{ events: Event[]; total: number } | ContentDenial> {
    const place = await placeOf(this.pool, communityId, viewerId);
    const denial = readDenial(place, 'events');
    if (denial || !place) return denial ?? ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;
    const size = limit || PER_PAGE;
    const [list, total] = await Promise.all([
      this.pool.query<EventRow>(
        `SELECT ${EVENT_COLUMNS} FROM community_events WHERE community_id = $1
         ORDER BY starts_at < now(),
           CASE WHEN starts_at >= now() THEN starts_at END ASC,
           starts_at DESC, id
         LIMIT $2 OFFSET $3`,
        [communityId, size, (page - 1) * size],
      ),
      this.pool.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM community_events WHERE community_id = $1',
        [communityId],
      ),
    ]);
    return {
      events: list.rows.map((row) => eventOf(row, place.community.htmlFormatting)),
      total: total.rows[0]?.count ?? 0,
    };
  }

  async get(eventId: string, viewerId: string): Promise<EventView | ContentDenial> {
    const row = await eventRow(this.pool, eventId);
    if (!row) return ContentDenial.CONTENT_DENIAL_NOT_FOUND;
    const place = await placeOf(this.pool, row.communityId, viewerId);
    const denial = readDenial(place, 'events');
    if (denial || !place) return denial ?? ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;
    const mine = row.authorId === viewerId;
    return {
      event: eventOf(row, place.community.htmlFormatting),
      mayEdit: mine && writeDenial(place, 'events') === undefined,
      mayDelete: mine || moderates(place),
    };
  }

  async create(
    communityId: string,
    authorId: string,
    fields: EventFields,
  ): Promise<Event | ContentDenial> {
    const kept = trimmed(fields);
    if (typeof kept !== 'object') return kept;
    return inTransaction(this.pool, async (transaction) => {
      const place = await placeOf(transaction, communityId, authorId, true);
      const denial = writeDenial(place, 'events');
      if (denial || !place) return denial ?? ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;
      if (await this.flood.tooFast(WRITES, authorId)) return ContentDenial.CONTENT_DENIAL_TOO_FAST;
      const { rows } = await transaction.query<EventRow>(
        `INSERT INTO community_events (id, community_id, author_id, title, description, place, starts_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${EVENT_COLUMNS}`,
        [
          randomUUIDv7(),
          communityId,
          authorId,
          kept.title,
          kept.description,
          kept.place,
          new Date(kept.startsAt),
        ],
      );
      return eventOf(rows[0] as EventRow, place.community.htmlFormatting);
    });
  }

  /** Only whoever created it: owners and moderators may only delete it (Help 82421, 2008). */
  async edit(
    eventId: string,
    authorId: string,
    fields: EventFields,
  ): Promise<Event | ContentDenial> {
    const kept = trimmed(fields);
    if (typeof kept !== 'object') return kept;
    return inTransaction(this.pool, async (transaction) => {
      const row = await eventRow(transaction, eventId, true);
      if (row?.authorId !== authorId) return ContentDenial.CONTENT_DENIAL_NOT_FOUND;
      const place = await placeOf(transaction, row.communityId, authorId, true);
      const denial = writeDenial(place, 'events');
      if (denial || !place) return denial ?? ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;
      const { rows } = await transaction.query<EventRow>(
        `UPDATE community_events SET title = $2, description = $3, place = $4, starts_at = $5
         WHERE id = $1 RETURNING ${EVENT_COLUMNS}`,
        [eventId, kept.title, kept.description, kept.place, new Date(kept.startsAt)],
      );
      return eventOf(rows[0] as EventRow, place.community.htmlFormatting);
    });
  }

  /** "visualizar": the details as this community would show them. */
  async preview(communityId: string, viewerId: string, description: string): Promise<string> {
    const place = await placeOf(this.pool, communityId, viewerId);
    if (!place || writeDenial(place, 'events')) return '';
    return render(description.trim(), place.community.htmlFormatting);
  }

  /** By its author, the owner or a moderator. */
  async delete(eventId: string, viewerId: string): Promise<string | undefined> {
    return inTransaction(this.pool, async (transaction) => {
      const event = await eventRow(transaction, eventId, true);
      if (!event) return undefined;
      if (event.authorId !== viewerId) {
        const place = await placeOf(transaction, event.communityId, viewerId, true);
        if (!place || !moderates(place)) return undefined;
      }
      await dropEvent(transaction, eventId);
      return event.communityId;
    });
  }

  /** The staff removed it. Gone already is no error. */
  async removeByStaff(eventId: string): Promise<void> {
    await dropEvent(this.pool, eventId);
  }
}

async function eventRow(
  database: Pool | PoolClient,
  eventId: string,
  hold = false,
): Promise<EventRow | undefined> {
  const { rows } = await database.query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM community_events WHERE id = $1 ${hold ? 'FOR UPDATE' : ''}`,
    [eventId],
  );
  return rows[0];
}

export async function dropEvent(database: Pool | PoolClient, eventId: string): Promise<void> {
  await database.query('DELETE FROM community_events WHERE id = $1', [eventId]);
}
