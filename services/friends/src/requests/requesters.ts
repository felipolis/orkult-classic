import type { Pool, PoolClient } from 'pg';

/**
 * Whether this person keeps the asker's request out: they chose countries, and the asker is from
 * none of them, or from one not known yet. Friends of friends may always ask.
 */
export async function needsTheirEmail(
  database: Pool | PoolClient,
  fromId: string,
  toId: string,
): Promise<boolean> {
  const { rowCount } = await database.query(
    `SELECT FROM people receiver LEFT JOIN people asker ON asker.user_id = $1
     WHERE receiver.user_id = $2 AND receiver.asked_from IS NOT NULL
       AND (asker.country IS NULL OR NOT asker.country = ANY(receiver.asked_from))
       AND NOT EXISTS (
         SELECT FROM friendships mine
         JOIN friendships theirs ON theirs.user_id = mine.friend_id AND theirs.friend_id = $2
         WHERE mine.user_id = $1
       )`,
    [fromId, toId],
  );
  return Boolean(rowCount);
}

/** The countries this person takes requests from; none when anyone may ask. */
export async function askedFrom(pool: Pool, userId: string): Promise<string[]> {
  const { rows } = await pool.query<{ countries: string[] | null }>(
    'SELECT asked_from AS countries FROM people WHERE user_id = $1',
    [userId],
  );
  return rows[0]?.countries ?? [];
}
