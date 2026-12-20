import { Injectable } from '@nestjs/common';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { updateIdOf } from './update.js';

/** Photos added to an album within this long are one update. */
const BATCH_MINUTES = 60;

/** What the boxes of Cassandra need from Postgres: what was removed, and the batches of photos. */
@Injectable()
export class UpdatesRepository {
  constructor(private readonly pool: Pool) {}

  /** Its updates are left out of every box from now on. Twice is once. */
  async withdraw(content: string): Promise<void> {
    await this.pool.query('INSERT INTO withdrawn (content) VALUES ($1) ON CONFLICT DO NOTHING', [
      content,
    ]);
  }

  /** Of these, what was removed or hidden, and who left Orkult. */
  async gone(
    contents: string[],
    actorIds: string[],
  ): Promise<{ withdrawn: Set<string>; erased: Set<string> }> {
    const [withdrawn, erased] = await Promise.all([
      this.pool.query<{ content: string }>(
        'SELECT content FROM withdrawn WHERE content = ANY($1::text[])',
        [contents],
      ),
      this.pool.query<{ id: string }>(
        'SELECT user_id::text AS id FROM erased_users WHERE user_id = ANY($1::bigint[])',
        [actorIds],
      ),
    ]);
    return {
      withdrawn: new Set(withdrawn.rows.map(({ content }) => content)),
      erased: new Set(erased.rows.map(({ id }) => id)),
    };
  }

  async isErased(userId: string): Promise<boolean> {
    return (await this.erasedAmong([userId])).size > 0;
  }

  /** Of these people, those who left Orkult. */
  async erasedAmong(userIds: string[]): Promise<Set<string>> {
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT user_id::text AS id FROM erased_users WHERE user_id = ANY($1::bigint[])',
      [userIds],
    );
    return new Set(rows.map(({ id }) => id));
  }

  /**
   * Puts photos in the album's batch of the hour around them, or starts one, and says which
   * update it is, how many photos it has now and when it started. A photo counted already is not
   * counted again, and a batch its owner hid takes no more photos: they make a new one.
   */
  async batchPhotos(
    albumId: string,
    photoIds: string[],
    at: Date,
    eventId: string,
  ): Promise<{ updateId: string; count: number; startedAt: Date }> {
    return inTransaction(this.pool, async (transaction) => {
      // Photos of the same album, read at the same time elsewhere, join the same batch.
      await transaction.query('SELECT pg_advisory_xact_lock(hashtext($1))', [albumId]);
      // An event read late still finds the batch it belongs to, even one started after it.
      const { rows } = await transaction.query<{ updateId: string; startedAt: Date }>(
        `SELECT update_id AS "updateId", started_at AS "startedAt" FROM photo_batches
         WHERE album_id = $1
           AND started_at > $2::timestamptz - $3 * interval '1 minute'
           AND started_at < $2::timestamptz + $3 * interval '1 minute'
           AND NOT EXISTS (SELECT FROM withdrawn WHERE content = 'update:' || update_id)
         ORDER BY started_at DESC LIMIT 1`,
        [albumId, at, BATCH_MINUTES],
      );
      const batch = rows[0] ?? { updateId: updateIdOf(at, 'photos', eventId), startedAt: at };
      const { updateId, startedAt } = batch;
      if (!rows[0]) {
        await transaction.query(
          `INSERT INTO photo_batches (update_id, album_id, started_at) VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING`,
          [updateId, albumId, startedAt],
        );
      }
      await transaction.query(
        `INSERT INTO batch_photos (update_id, photo_id)
         SELECT $1, unnest($2::uuid[]) ON CONFLICT DO NOTHING`,
        [updateId, photoIds],
      );
      const { rows: counted } = await transaction.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM batch_photos WHERE update_id = $1',
        [updateId],
      );
      return { updateId, count: counted[0]?.count ?? photoIds.length, startedAt };
    });
  }

  /** Nothing older than the updates themselves, 30 days, is needed any more. */
  async forgetOld(): Promise<void> {
    await this.pool.query("DELETE FROM withdrawn WHERE withdrawn_at < now() - interval '31 days'");
    await this.pool.query(
      "DELETE FROM photo_batches WHERE started_at < now() - interval '31 days'",
    );
  }
}
