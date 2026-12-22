import { randomUUIDv7 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ContentDenial, type Event } from '@orkult/contracts/communities';
import {
  MAX_EVENT_DESCRIPTION_LENGTH,
  MAX_EVENT_TITLE_LENGTH,
  MAX_PLACE_LENGTH,
  PER_PAGE,
} from '@orkult/contracts/community-rules';
import { Flood, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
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

function eventOf(row: EventRow): Event {
  return {
    id: row.id,
    communityId: row.communityId,
    authorId: row.authorId,
    title: row.title,
    description: row.description,
    place: row.place,
    startsAt: row.startsAt.getTime(),
    createdAt: row.createdAt.getTime(),
  };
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
  ): Promise<{ events: Event[]; total: number; moderates: boolean } | ContentDenial> {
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
      events: list.rows.map(eventOf),
      total: total.rows[0]?.count ?? 0,
      moderates: moderates(place),
    };
  }

  async create(
    communityId: string,
    authorId: string,
    fields: { title: string; description: string; place: string; startsAt: number },
  ): Promise<Event | ContentDenial> {
    const title = fields.title.trim();
    const description = fields.description.trim();
    const where = fields.place.trim();
    if (!title) return ContentDenial.CONTENT_DENIAL_EMPTY;
    if (
      title.length > MAX_EVENT_TITLE_LENGTH ||
      description.length > MAX_EVENT_DESCRIPTION_LENGTH ||
      where.length > MAX_PLACE_LENGTH
    ) {
      return ContentDenial.CONTENT_DENIAL_TOO_LONG;
    }
    return inTransaction(this.pool, async (transaction) => {
      const denial = writeDenial(await placeOf(transaction, communityId, authorId, true), 'events');
      if (denial) return denial;
      if (await this.flood.tooFast(WRITES, authorId)) return ContentDenial.CONTENT_DENIAL_TOO_FAST;
      const { rows } = await transaction.query<EventRow>(
        `INSERT INTO community_events (id, community_id, author_id, title, description, place, starts_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${EVENT_COLUMNS}`,
        [
          randomUUIDv7(),
          communityId,
          authorId,
          title,
          description,
          where,
          new Date(fields.startsAt),
        ],
      );
      return eventOf(rows[0] as EventRow);
    });
  }

  /** By its author, the owner or a moderator. */
  async delete(eventId: string, viewerId: string): Promise<string | undefined> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ communityId: string; authorId: string }>(
        `SELECT community_id::text AS "communityId", author_id::text AS "authorId"
         FROM community_events WHERE id = $1 FOR UPDATE`,
        [eventId],
      );
      const event = rows[0];
      if (!event) return undefined;
      if (event.authorId !== viewerId) {
        const place = await placeOf(transaction, event.communityId, viewerId);
        if (!place || !moderates(place)) return undefined;
      }
      await transaction.query('DELETE FROM community_events WHERE id = $1', [eventId]);
      return event.communityId;
    });
  }
}
