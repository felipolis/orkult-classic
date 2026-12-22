import { Injectable } from '@nestjs/common';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';
import { dropTopics, ForumService } from '../forum/forum.service.js';
import { countVotes } from '../polls/polls.service.js';

/**
 * Someone left Orkult: they leave every community, and everything they wrote goes, their topics
 * with everyone's answers, as when a topic is deleted. A community they owned stays, without
 * owner, for the first member who claims it.
 */
@Injectable()
export class ErasePerson {
  constructor(
    private readonly pool: Pool,
    private readonly forum: ForumService,
  ) {}

  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      // First: from here on, nothing for or from this person is written again.
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      // Their communities first, in one order, as every change of members takes them.
      await transaction.query(
        `SELECT FROM communities WHERE id IN (
           SELECT community_id FROM members WHERE user_id = $1
           UNION SELECT community_id FROM join_requests WHERE user_id = $1
         ) ORDER BY id FOR NO KEY UPDATE`,
        [userId],
      );
      const { rows: left } = await transaction.query<{ communityId: string }>(
        'DELETE FROM members WHERE user_id = $1 RETURNING community_id::text AS "communityId"',
        [userId],
      );
      await transaction.query(
        'UPDATE communities SET member_count = member_count - 1 WHERE id = ANY($1::bigint[])',
        [left.map(({ communityId }) => communityId)],
      );
      for (const table of ['join_requests', 'validations']) {
        await transaction.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
      }
      await transaction.query('DELETE FROM ownership_offers WHERE from_id = $1 OR to_id = $1', [
        userId,
      ]);
      await transaction.query('UPDATE communities SET created_by = NULL WHERE created_by = $1', [
        userId,
      ]);

      const { rows: topics } = await transaction.query<{ id: string }>(
        'SELECT id::text FROM topics WHERE author_id = $1',
        [userId],
      );
      await dropTopics(
        transaction,
        topics.map(({ id }) => id),
      );
      await transaction.query('UPDATE topics SET last_author_id = NULL WHERE last_author_id = $1', [
        userId,
      ]);
      await transaction.query('DELETE FROM polls WHERE author_id = $1', [userId]);
      const { rows: votes } = await transaction.query<{ pollId: string; position: number }>(
        'DELETE FROM poll_votes WHERE user_id = $1 RETURNING poll_id::text AS "pollId", position',
        [userId],
      );
      for (const { pollId, position } of votes) await countVotes(transaction, pollId, position, -1);
      await transaction.query('DELETE FROM community_events WHERE author_id = $1', [userId]);
    });

    // A post counted but not yet in Cassandra would be missed: the erase comes back for it.
    const { rowCount } = await this.pool.query(
      'SELECT FROM writing_posts WHERE author_id = $1 LIMIT 1',
      [userId],
    );
    if (rowCount) throw new Error('Posts of this person are still on their way');
    await this.forum.removeAllBy(userId);
  }
}
