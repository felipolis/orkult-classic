import type { Pool, PoolClient } from 'pg';

/** Everything inside happens, or nothing does. */
export async function inTransaction<Result>(
  pool: Pool,
  work: (transaction: PoolClient) => Promise<Result>,
): Promise<Result> {
  const client = await pool.connect();
  let broken: Error | undefined;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch((failure: Error) => {
      broken = failure;
    });
    throw error;
  } finally {
    // A connection that could not roll back is thrown away instead of reused.
    client.release(broken);
  }
}

/**
 * Makes the transactions about the same people wait for each other until they end, even before
 * any row of theirs exists. Always lowest id first, so two of them never wait in a ring.
 */
export async function lockPeople(transaction: PoolClient, ...userIds: string[]): Promise<void> {
  const ordered = [...new Set(userIds)].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
  for (const userId of ordered) {
    await transaction.query('SELECT pg_advisory_xact_lock($1::bigint)', [userId]);
  }
}
