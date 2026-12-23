import type { PoolClient } from 'pg';

/**
 * What is left to take away outside Postgres. "photo": a photo id; "topic": a topic id, all its
 * posts; "post": "topic/post/author".
 */
export type CleanupKind = 'photo' | 'topic' | 'post';

/** Written down in the transaction that takes the rows away; once each. Answers the new ones. */
export async function noteForCleanup(
  transaction: PoolClient,
  kind: CleanupKind,
  targets: string[],
): Promise<string[]> {
  if (!targets.length) return [];
  const { rows } = await transaction.query<{ target: string }>(
    `INSERT INTO cleanups (kind, target) SELECT $1, unnest($2::text[])
     ON CONFLICT DO NOTHING RETURNING target`,
    [kind, targets],
  );
  return rows.map(({ target }) => target);
}
