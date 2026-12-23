import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { inTransaction, type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';
import { dropTopics, postOfTarget } from '../forum/forum.service.js';
import { correctLastPost } from '../forum/last-post.js';
import { PostStore } from '../forum/post-store.js';
import { Sweeps } from '../forum/sweeps.js';
import { PhotoStore } from '../photos/photo-store.js';
import { announceTopics } from '../search/searchable.js';
import type { CleanupKind } from './notes.js';

const MINUTE_MS = 60 * 1_000;
/**
 * A cleanup waits this long, so a photo still being stored, or a post still on its way to a
 * topic just deleted, has arrived: what it wrote goes too.
 */
const SETTLED = '10 minutes';
/**
 * A post counted this long ago and still not in Cassandra never will be: far longer than the
 * driver waits for a write, so a slow one is never taken for lost.
 */
const LOST = '5 minutes';
const BATCH = 100;

/**
 * What is left once rows are gone: photos in the bucket and posts in Cassandra. Each was written
 * down in the transaction that took the rows away, so nothing is forgotten when the service stops
 * halfway; each is crossed out only once it is done. The posts that were counted but never reached
 * Cassandra are uncounted, and what an owner swept away is looked for again.
 */
@Injectable()
export class Cleanup implements OnApplicationBootstrap, OnApplicationShutdown {
  private cleaning?: Repetition;

  constructor(
    private readonly pool: Pool,
    private readonly photos: PhotoStore,
    private readonly posts: PostStore,
    private readonly sweeps: Sweeps,
  ) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat('Cleanup', MINUTE_MS, (stopping) => this.cleanAll(stopping));
  }

  async cleanAll(stopping?: AbortSignal, settled = SETTLED, lost = LOST): Promise<void> {
    while (!stopping?.aborted && (await this.settleLost(lost)) === BATCH) {}
    await this.sweeps.runAll(settled, stopping);
    while (!stopping?.aborted && (await this.cleanSome(settled)) === BATCH) {}
  }

  /** Posts counted long ago and not crossed out: those Cassandra has are done; the others uncounted. */
  private async settleLost(lost: string): Promise<number> {
    const { rows } = await this.pool.query<{ postId: string; topicId: string; authorId: string }>(
      `SELECT post_id::text AS "postId", topic_id::text AS "topicId", author_id::text AS "authorId"
       FROM writing_posts WHERE since < now() - $1::interval LIMIT $2`,
      [lost, BATCH],
    );
    for (const { postId, topicId } of rows) {
      const arrived = (await this.posts.authorOf(topicId, postId)) !== undefined;
      await inTransaction(this.pool, async (transaction) => {
        const { rowCount } = await transaction.query(
          'DELETE FROM writing_posts WHERE post_id = $1',
          [postId],
        );
        if (rowCount === 0 || arrived) return;
        // A topic whose first post never arrived has nothing to show: it goes.
        const { rows: topics } = await transaction.query<{ empty: boolean }>(
          `UPDATE topics SET post_count = greatest(post_count - 1, 0) WHERE id = $1
           RETURNING post_count = 0 OR first_post_id = $2 AS empty`,
          [topicId, postId],
        );
        if (topics[0]?.empty) {
          await dropTopics(transaction, [topicId]);
        } else if (topics[0]) {
          await correctLastPost(transaction, this.posts, topicId, [postId]);
          await announceTopics(transaction, [topicId]);
        }
      });
    }
    return rows.length;
  }

  private async cleanSome(settled: string): Promise<number> {
    const { rows } = await this.pool.query<{ kind: CleanupKind; target: string }>(
      `SELECT kind, target FROM cleanups WHERE since < now() - $1::interval
       ORDER BY since LIMIT $2`,
      [settled, BATCH],
    );
    for (const { kind, target } of rows) {
      switch (kind) {
        case 'photo':
          await this.photos.erase(target);
          break;
        case 'topic':
          await this.posts.removeTopic(target);
          break;
        case 'post':
          await this.posts.remove(postOfTarget(target));
          break;
      }
      await this.pool.query('DELETE FROM cleanups WHERE kind = $1 AND target = $2', [kind, target]);
    }
    return rows.length;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }
}
