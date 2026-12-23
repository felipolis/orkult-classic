import { Injectable } from '@nestjs/common';
import { MAX_BOOKMARKS } from '@orkult/contracts/people-rules';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { lockPeopleStillHere } from '../people/people.js';
import { RelationCache } from '../relation/relation-cache.js';

/** "bookmarks": a private list, so nothing is announced and nobody is told. */
@Injectable()
export class BookmarksService {
  constructor(
    private readonly pool: Pool,
    private readonly cache: RelationCache,
  ) {}

  /** False when the list is full. Counted with the owner's row locked. */
  async add(userId: string, bookmarkedId: string): Promise<boolean> {
    const added = await inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, userId, bookmarkedId))) return true;
      const { rows } = await transaction.query<{ others: number }>(
        `SELECT count(*)::int AS others FROM bookmarks
         WHERE user_id = $1 AND bookmarked_id <> $2`,
        [userId, bookmarkedId],
      );
      if ((rows[0]?.others ?? 0) >= MAX_BOOKMARKS) return false;
      await transaction.query(
        'INSERT INTO bookmarks (user_id, bookmarked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [userId, bookmarkedId],
      );
      return true;
    });
    await this.cache.changed(userId);
    return added;
  }

  async remove(userId: string, bookmarkedId: string): Promise<void> {
    await this.pool.query('DELETE FROM bookmarks WHERE user_id = $1 AND bookmarked_id = $2', [
      userId,
      bookmarkedId,
    ]);
    await this.cache.changed(userId);
  }

  /** The most recent first. */
  async list(userId: string): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT bookmarked_id::text AS id FROM bookmarks
       WHERE user_id = $1 ORDER BY since DESC, bookmarked_id`,
      [userId],
    );
    return rows.map(({ id }) => id);
  }
}
