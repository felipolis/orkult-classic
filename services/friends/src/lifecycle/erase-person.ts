import { Injectable } from '@nestjs/common';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { lockPeopleStillHere } from '../people/people.js';
import { RelationCache } from '../relation/relation-cache.js';

/** Someone left Orkult: their friendships, requests, groups and lists go with them. */
@Injectable()
export class ErasePerson {
  constructor(
    private readonly pool: Pool,
    private readonly cache: RelationCache,
  ) {}

  async erase(userId: string): Promise<void> {
    const friends = await inTransaction(this.pool, async (transaction) => {
      // A request or an answer about this person in the middle of its work ends first.
      await lockPeopleStillHere(transaction, userId);
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      const { rows } = await transaction.query<{ id: string }>(
        `DELETE FROM friendships WHERE user_id = $1 OR friend_id = $1
         RETURNING (CASE WHEN user_id = $1 THEN friend_id ELSE user_id END)::text AS id`,
        [userId],
      );
      await transaction.query('DELETE FROM requests WHERE from_id = $1 OR to_id = $1', [userId]);
      await transaction.query('DELETE FROM groups WHERE owner_id = $1', [userId]);
      await transaction.query('DELETE FROM ignores WHERE user_id = $1 OR ignored_id = $1', [
        userId,
      ]);
      await transaction.query('DELETE FROM bookmarks WHERE user_id = $1 OR bookmarked_id = $1', [
        userId,
      ]);
      await transaction.query('DELETE FROM invitations WHERE user_id = $1', [userId]);
      await transaction.query('DELETE FROM people WHERE user_id = $1', [userId]);
      return [...new Set(rows.map(({ id }) => id))];
    });
    // Friends in common went through this person, so every former friend changed too.
    await this.cache.changed(userId, ...friends);
  }
}
