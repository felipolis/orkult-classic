import type { PoolClient } from 'pg';

/** Who of these people left Orkult. Asked after locking them, in the same transaction. */
export async function erasedAmong(
  transaction: PoolClient,
  ...userIds: string[]
): Promise<Set<string>> {
  const { rows } = await transaction.query<{ userId: string }>(
    'SELECT user_id::text AS "userId" FROM erased_users WHERE user_id = ANY($1::bigint[])',
    [userIds],
  );
  return new Set(rows.map(({ userId }) => userId));
}

export async function anyErased(transaction: PoolClient, ...userIds: string[]): Promise<boolean> {
  return (await erasedAmong(transaction, ...userIds)).size > 0;
}
