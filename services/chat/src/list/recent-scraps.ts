import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';
import { SCRAPS_DAYS } from './chat-list.service.js';

/** Older scraps are looked for once an hour. */
const PRUNE_EVERY_MS = 60 * 60 * 1_000;

/** The scraps of the last 30 days, whom each person writes to, for ranking their chat list. */
@Injectable()
export class RecentScraps implements OnApplicationBootstrap, OnApplicationShutdown {
  private pruning?: Repetition;

  constructor(private readonly pool: Pool) {}

  onApplicationBootstrap(): void {
    this.pruning = repeat('RecentScrapsPrune', PRUNE_EVERY_MS, async () => {
      await this.pool.query(
        'DELETE FROM recent_scraps WHERE sent_at < now() - make_interval(days => $1)',
        [SCRAPS_DAYS],
      );
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pruning?.stop();
  }

  /** A scrap read twice counts once; one about someone who left does not count. */
  async keep(scrap: { scrapId: string; authorId: string; ownerId: string; sentAt: Date }) {
    if (scrap.authorId === scrap.ownerId) return;
    await this.pool.query(
      `INSERT INTO recent_scraps (scrap_id, author_id, owner_id, sent_at)
       SELECT $1, $2, $3, $4
       WHERE $4 > now() - make_interval(days => $5)
         AND NOT EXISTS (SELECT 1 FROM erased_users WHERE user_id IN ($2, $3))
       ON CONFLICT (scrap_id) DO NOTHING`,
      [scrap.scrapId, scrap.authorId, scrap.ownerId, scrap.sentAt, SCRAPS_DAYS],
    );
  }
}
