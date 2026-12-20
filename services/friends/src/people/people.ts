import type { PoolClient } from 'pg';

/**
 * Locks the rows of these people until the transaction ends. Always in the order of their ids,
 * so two transactions about the same two people wait in line instead of in a circle. False when
 * one of them left Orkult, even while this waited: then nothing about them may be written.
 */
export async function lockPeopleStillHere(
  transaction: PoolClient,
  ...userIds: string[]
): Promise<boolean> {
  const ids = [...new Set(userIds)].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
  await transaction.query(
    'INSERT INTO people (user_id) SELECT unnest($1::bigint[]) ON CONFLICT DO NOTHING',
    [ids],
  );
  await transaction.query(
    'SELECT FROM people WHERE user_id = ANY($1::bigint[]) ORDER BY user_id FOR UPDATE',
    [ids],
  );
  // A new statement, so it sees an erasing that ended while the lock above waited.
  const { rowCount } = await transaction.query(
    `DELETE FROM people WHERE user_id = ANY($1::bigint[])
       AND user_id IN (SELECT user_id FROM erased_users)`,
    [ids],
  );
  return !rowCount;
}

export async function friendCount(transaction: PoolClient, userId: string): Promise<number> {
  const { rows } = await transaction.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM friendships WHERE user_id = $1',
    [userId],
  );
  return rows[0]?.count ?? 0;
}

/** Two rows, one for each side. */
export async function befriend(transaction: PoolClient, a: string, b: string): Promise<void> {
  await transaction.query(
    'INSERT INTO friendships (user_id, friend_id) VALUES ($1, $2), ($2, $1) ON CONFLICT DO NOTHING',
    [a, b],
  );
}
