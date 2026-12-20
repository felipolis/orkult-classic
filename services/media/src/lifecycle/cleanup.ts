import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { inTransaction, type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';
import { cleanUpLater } from '../albums/albums.service.js';
import { CommentsService } from '../comments/comments.service.js';
import { FileStore } from '../files/file-store.js';

const MINUTE_MS = 60 * 1_000;
/**
 * A cleanup waits this long, so a worker still making the sizes of a photo just deleted has
 * finished: what it wrote goes too.
 */
const SETTLED = '10 minutes';
/** A photo whose file never came, never became a photo, or no scrap claimed, goes after a day. */
const ABANDONED = '1 day';
const BATCH = 100;

/**
 * What is left once rows are gone: files in the bucket and comments in Cassandra. Each was
 * written down in the transaction that took the rows away, so nothing is forgotten when a
 * service stops halfway; each is crossed out only once it is done.
 */
@Injectable()
export class Cleanup implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(Cleanup.name);
  private cleaning?: Repetition;

  constructor(
    private readonly pool: Pool,
    private readonly files: FileStore,
    private readonly comments: CommentsService,
  ) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat('Cleanup', MINUTE_MS, (stopping) => this.cleanAll(stopping));
  }

  async cleanAll(stopping?: AbortSignal, settled = SETTLED): Promise<void> {
    await this.dropAbandoned();
    while (!stopping?.aborted && (await this.cleanSome(settled)) === BATCH) {}
  }

  private async dropAbandoned(): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ id: string }>(
        `DELETE FROM photos WHERE (state <> 'ready' OR NOT claimed)
           AND added_at < now() - $1::interval
         RETURNING id`,
        [ABANDONED],
      );
      await cleanUpLater(
        transaction,
        rows.map(({ id }) => id),
      );
    });
  }

  /** How many it did: every copy of the service may clean, each takes its own rows. */
  private async cleanSome(settled: string): Promise<number> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{
        kind: 'file' | 'original' | 'comments';
        target: string;
      }>(
        `SELECT kind, target FROM cleanups WHERE since < now() - $1::interval
         ORDER BY since LIMIT $2 FOR UPDATE SKIP LOCKED`,
        [settled, BATCH],
      );
      const photoIds = (kind: string) =>
        rows.filter((row) => row.kind === kind).map(({ target }) => target);
      await this.files.remove(photoIds('file'));
      await this.files.removeOriginals(photoIds('original'));
      for (const photoId of photoIds('comments')) await this.comments.removeAllOn(photoId);
      await transaction.query(
        `DELETE FROM cleanups c USING unnest($1::text[], $2::text[]) AS done (kind, target)
         WHERE c.kind = done.kind AND c.target = done.target`,
        [rows.map(({ kind }) => kind), rows.map(({ target }) => target)],
      );
      if (rows.length) this.logger.log(`Cleaned up after ${rows.length} removals`);
      return rows.length;
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }
}
