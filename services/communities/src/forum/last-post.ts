import type { PoolClient } from 'pg';
import { type PostStore, writtenAt } from './post-store.js';

/** Posts read at a time while looking for the newest one left. */
const LOOKED_AT = 50;

/**
 * A topic says who posted last and when: once that post is taken away, it says so of the newest
 * one left. The topic is held by the transaction, and those going may still be in Cassandra.
 */
export async function correctLastPost(
  transaction: PoolClient,
  posts: PostStore,
  topicId: string,
  going: string[],
): Promise<void> {
  const { rows } = await transaction.query<{ lastPostAt: Date }>(
    'SELECT last_post_at AS "lastPostAt" FROM topics WHERE id = $1',
    [topicId],
  );
  const last = rows[0]?.lastPostAt.getTime();
  if (last === undefined || !going.some((postId) => writtenAt(postId) === last)) return;

  const gone = new Set(going);
  let page = await posts.page(topicId, { $case: 'last' }, LOOKED_AT);
  let left = page.posts.findLast(({ id }) => !gone.has(id));
  while (!left && page.moreBefore && page.posts[0]) {
    page = await posts.page(topicId, { $case: 'before', value: page.posts[0].id }, LOOKED_AT);
    left = page.posts.findLast(({ id }) => !gone.has(id));
  }
  if (!left) return;
  await transaction.query(
    `UPDATE topics SET last_post_at = $2, last_author_id = $3, last_anonymous = $4 WHERE id = $1`,
    [topicId, new Date(left.writtenAt), left.authorId, left.anonymous],
  );
}
