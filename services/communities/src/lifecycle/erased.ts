import type { PoolClient } from 'pg';

/** Whether someone left Orkult: nothing about them is written again. */
export async function isErased(transaction: PoolClient, userId: string): Promise<boolean> {
  const { rowCount } = await transaction.query('SELECT FROM erased_users WHERE user_id = $1', [
    userId,
  ]);
  return rowCount === 1;
}
