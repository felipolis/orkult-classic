import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { MAX_TESTIMONIAL_LENGTH, TESTIMONIALS_PER_PAGE } from '@orkult/contracts/scrap-rules';
import { type Testimonial, WriteTestimonialDenial } from '@orkult/contracts/testimonials';
import { TestimonialsEvent } from '@orkult/contracts/testimonials-events';
import { render } from '@orkult/formatting';
import { announce, inTransaction, LiveNotices, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { PeopleClient } from '../people/people.client.js';

type Row = {
  id: string;
  authorId: string;
  ownerId: string;
  text: string;
  writtenAt: Date;
  acceptedAt: Date | null;
};

const COLUMNS = `id, author_id::text AS "authorId", owner_id::text AS "ownerId", text,
  written_at AS "writtenAt", accepted_at AS "acceptedAt"`;

/**
 * Testimonials, as the Help of 2007–2008 tells them: only friends write, up to 1024 characters;
 * the owner accepts or declines before anyone sees it; nobody edits it after; the author and the
 * owner may each remove it. They stay when the friendship ends [inferred].
 */
@Injectable()
export class TestimonialsService {
  constructor(
    private readonly pool: Pool,
    private readonly people: PeopleClient,
    private readonly live: LiveNotices,
  ) {}

  async write(
    authorId: string,
    ownerId: string,
    typed: string,
  ): Promise<Testimonial | WriteTestimonialDenial> {
    const text = typed.trim();
    if (!text) return WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_EMPTY;
    if (text.length > MAX_TESTIMONIAL_LENGTH) {
      return WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_TOO_LONG;
    }
    const notFriends = WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_NOT_FRIENDS;
    if (authorId === ownerId) return notFriends;
    const between = await this.people.between(authorId, ownerId);
    if (!between.close) return notFriends;
    // From someone the owner ignores, it is kept hidden: the author sees it waiting, as always.
    const hidden = between.ownerIgnoresAuthor;

    const written = await inTransaction(this.pool, async (transaction) => {
      // An erasing of either waits for this, or this sees it: nothing outlives a person.
      await lockPeople(transaction, authorId, ownerId);
      if (await anyErased(transaction, authorId, ownerId)) return notFriends;
      const { rows } = await transaction.query<Row>(
        `INSERT INTO testimonials (id, author_id, owner_id, text, hidden) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (author_id, owner_id) WHERE accepted_at IS NULL DO NOTHING
         RETURNING ${COLUMNS}`,
        [randomUUID(), authorId, ownerId, text, hidden],
      );
      const row = rows[0];
      if (!row) return WriteTestimonialDenial.WRITE_TESTIMONIAL_DENIAL_ALREADY_WAITING;
      if (hidden) return present(row);
      await tell(transaction, ownerId, {
        $case: 'written',
        value: { testimonialId: row.id, authorId, ownerId },
      });
      return present(row);
    });
    if (typeof written === 'object' && !hidden) {
      await this.live.tell(ownerId, { changed: 'testimonials' });
    }
    return written;
  }

  /** Answering twice, or one already removed, changes nothing. */
  async answer(ownerId: string, testimonialId: string, accept: boolean): Promise<void> {
    if (!accept) {
      await this.pool.query(
        'DELETE FROM testimonials WHERE id = $1 AND owner_id = $2 AND accepted_at IS NULL AND NOT hidden',
        [testimonialId, ownerId],
      );
      return;
    }
    await inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ authorId: string }>(
        `SELECT author_id::text AS "authorId" FROM testimonials
         WHERE id = $1 AND owner_id = $2 AND accepted_at IS NULL AND NOT hidden FOR UPDATE`,
        [testimonialId, ownerId],
      );
      const authorId = rows[0]?.authorId;
      if (!authorId) return;
      // The one accepted before, from the same author, makes way, and leaves the updates too.
      const { rows: replaced } = await transaction.query<{ id: string }>(
        `DELETE FROM testimonials
         WHERE author_id = $1 AND owner_id = $2 AND accepted_at IS NOT NULL
         RETURNING id`,
        [authorId, ownerId],
      );
      for (const { id } of replaced) {
        await tell(transaction, ownerId, {
          $case: 'removed',
          value: { testimonialId: id, ownerId },
        });
      }
      await transaction.query('UPDATE testimonials SET accepted_at = now() WHERE id = $1', [
        testimonialId,
      ]);
      await tell(transaction, ownerId, {
        $case: 'accepted',
        value: { testimonialId, authorId, ownerId },
      });
    });
  }

  /** The author or the owner; anyone else changes nothing. */
  async remove(userId: string, testimonialId: string): Promise<void> {
    const ownerId = await inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ ownerId: string; accepted: boolean }>(
        `DELETE FROM testimonials WHERE id = $1 AND (author_id = $2 OR owner_id = $2)
         RETURNING owner_id::text AS "ownerId", accepted_at IS NOT NULL AS accepted`,
        [testimonialId, userId],
      );
      const [removed] = rows;
      // Only an accepted one was ever an update of the owner's friends.
      if (removed?.accepted) {
        await tell(transaction, removed.ownerId, {
          $case: 'removed',
          value: { testimonialId, ownerId: removed.ownerId },
        });
      }
      return removed?.ownerId;
    });
    if (ownerId && ownerId !== userId) await this.live.tell(ownerId, { changed: 'testimonials' });
  }

  /** A page of the accepted ones and, for the owner, the newest of those waiting. */
  async list(ownerId: string, viewerId: string | undefined, page: number) {
    const own = viewerId === ownerId;
    const [accepted, waiting, totals] = await Promise.all([
      this.page('owner_id = $1 AND accepted_at IS NOT NULL AND NOT hidden', ownerId, page),
      own ? this.page('owner_id = $1 AND accepted_at IS NULL AND NOT hidden', ownerId, 1) : [],
      this.pool.query<{ accepted: number; waiting: number }>(
        `SELECT count(accepted_at)::int AS accepted, (count(*) - count(accepted_at))::int AS waiting
         FROM testimonials WHERE owner_id = $1 AND NOT hidden`,
        [ownerId],
      ),
    ]);
    const total = totals.rows[0];
    return {
      accepted,
      waiting,
      acceptedTotal: total?.accepted ?? 0,
      waitingTotal: own ? (total?.waiting ?? 0) : 0,
    };
  }

  async written(authorId: string, page: number) {
    const [written, { rows }] = await Promise.all([
      this.page('author_id = $1', authorId, page),
      this.pool.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM testimonials WHERE author_id = $1',
        [authorId],
      ),
    ]);
    return { written, total: rows[0]?.total ?? 0 };
  }

  /** The newest first; "which" is one of the conditions above, about the person $1. */
  private async page(which: string, userId: string, page: number): Promise<Testimonial[]> {
    const { rows } = await this.pool.query<Row>(
      `SELECT ${COLUMNS} FROM testimonials WHERE ${which}
       ORDER BY coalesce(accepted_at, written_at) DESC, id DESC LIMIT $2 OFFSET $3`,
      [userId, TESTIMONIALS_PER_PAGE, (page - 1) * TESTIMONIALS_PER_PAGE],
    );
    return rows.map(present);
  }

  async countWaiting(ownerId: string): Promise<number> {
    const { rows } = await this.pool.query<{ total: number }>(
      'SELECT count(*)::int AS total FROM testimonials WHERE owner_id = $1 AND accepted_at IS NULL AND NOT hidden',
      [ownerId],
    );
    return rows[0]?.total ?? 0;
  }

  /** Someone left Orkult: what they wrote and what was written about them goes. */
  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      await transaction.query('DELETE FROM testimonials WHERE author_id = $1 OR owner_id = $1', [
        userId,
      ]);
    });
  }
}

async function anyErased(transaction: PoolClient, ...userIds: string[]): Promise<boolean> {
  const { rowCount } = await transaction.query(
    'SELECT FROM erased_users WHERE user_id = ANY($1::bigint[])',
    [userIds],
  );
  return Boolean(rowCount);
}

async function tell(
  transaction: PoolClient,
  ownerId: string,
  event: NonNullable<TestimonialsEvent['event']>,
): Promise<void> {
  await announce(transaction, {
    topic: 'testimonials',
    key: ownerId,
    payload: TestimonialsEvent.encode({ event }).finish(),
  });
}

/** Styles and smileys of scraps, never HTML: a testimonial shows on a page everyone may see. */
function present(row: Row): Testimonial {
  return {
    id: row.id,
    authorId: row.authorId,
    ownerId: row.ownerId,
    html: render(row.text, false),
    accepted: row.acceptedAt !== null,
    writtenAt: (row.acceptedAt ?? row.writtenAt).getTime(),
  };
}
