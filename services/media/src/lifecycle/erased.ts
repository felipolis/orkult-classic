import type { Pool, PoolClient } from 'pg';

/**
 * Someone left Orkult: nothing about them may be written again. Ask under their lock, or, for
 * what is written elsewhere (Cassandra), ask again once it is written.
 */
export async function anyErased(
  database: Pool | PoolClient,
  ...userIds: string[]
): Promise<boolean> {
  const { rowCount } = await database.query(
    'SELECT FROM erased_users WHERE user_id = ANY($1::bigint[])',
    [userIds],
  );
  return Boolean(rowCount);
}
