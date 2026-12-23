import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { inTransaction, type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';
import { PhotoStore } from '../photos/photo-store.js';
import { LIVED_IN } from '../places/city-places.worker.js';

const MINUTE_MS = 60 * 1000;

/**
 * Erases what nobody needs any more: from the bucket, the photos no profile points to; from the
 * database, the places where nobody lives any more and, after two weeks, the note of who left, when
 * nothing about them can still be on its way.
 */
@Injectable()
export class LeftoversCleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private cleaning?: Repetition;

  constructor(
    private readonly pool: Pool,
    private readonly store: PhotoStore,
  ) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat(LeftoversCleaner.name, MINUTE_MS, (stopping) => this.clean(stopping));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }

  /** One photo at a time, each taken by one copy of the service only. */
  async clean(stopping?: AbortSignal): Promise<void> {
    while (!stopping?.aborted && (await this.eraseNext()));
    await this.forgetPlaces();
    await this.pool.query("DELETE FROM erased_users WHERE erased_at < now() - interval '14 days'");
  }

  /** Held first and looked at again after: someone may have moved in meanwhile. */
  private forgetPlaces(): Promise<void> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ place: string }>(
        `SELECT ctid::text AS place FROM places WHERE NOT ${LIVED_IN} FOR UPDATE SKIP LOCKED`,
      );
      if (rows.length === 0) return;
      await transaction.query(
        `DELETE FROM places WHERE ctid = ANY($1::tid[]) AND NOT ${LIVED_IN}`,
        [rows.map(({ place }) => place)],
      );
    });
  }

  private eraseNext(): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ photo: string }>(
        `SELECT photo FROM old_photos WHERE erase_after <= now()
         ORDER BY erase_after LIMIT 1 FOR UPDATE SKIP LOCKED`,
      );
      const old = rows[0];
      if (!old) return false;
      await this.store.erase(old.photo);
      await transaction.query('DELETE FROM old_photos WHERE photo = $1', [old.photo]);
      return true;
    });
  }
}
