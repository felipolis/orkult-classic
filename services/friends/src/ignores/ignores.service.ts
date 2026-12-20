import { Injectable } from '@nestjs/common';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { lockPeopleStillHere } from '../people/people.js';
import { RelationCache } from '../relation/relation-cache.js';

/** The list is private, and nothing is announced: the ignored person never finds out. */
@Injectable()
export class IgnoresService {
  constructor(
    private readonly pool: Pool,
    private readonly cache: RelationCache,
  ) {}

  /**
   * Requests between the two stay as they are: theirs is hidden from the one who ignores, and one's
   * own may still be accepted. Taking either away would show them they are ignored.
   */
  async ignore(userId: string, ignoredId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      // Someone who just left leaves no row behind.
      if (!(await lockPeopleStillHere(transaction, userId, ignoredId))) return;
      await transaction.query(
        'INSERT INTO ignores (user_id, ignored_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [userId, ignoredId],
      );
    });
    await this.cache.changed(userId, ignoredId);
  }

  async stop(userId: string, ignoredId: string): Promise<void> {
    await this.pool.query('DELETE FROM ignores WHERE user_id = $1 AND ignored_id = $2', [
      userId,
      ignoredId,
    ]);
    await this.cache.changed(userId, ignoredId);
  }

  /** Who among these people ignores this one. */
  async whoIgnores(userId: string, among: string[]): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT user_id::text AS id FROM ignores WHERE ignored_id = $1 AND user_id = ANY($2::bigint[])',
      [userId, among],
    );
    return rows.map(({ id }) => id);
  }

  /** The most recent first. */
  async list(userId: string): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT ignored_id::text AS id FROM ignores WHERE user_id = $1 ORDER BY since DESC',
      [userId],
    );
    return rows.map(({ id }) => id);
  }
}
