import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';
import { announceCounts } from './searchable.js';

/** How often the search hears of the counts of members that changed [inferred]. */
const EVERY_MS = 10 * 60 * 1_000;
const BATCH = 500;

/** Tells the search, now and then, how many members each community that changed has. */
@Injectable()
export class CountsAnnouncer implements OnApplicationBootstrap, OnApplicationShutdown {
  private announcing?: Repetition;

  constructor(private readonly pool: Pool) {}

  onApplicationBootstrap(): void {
    this.announcing = repeat('Counts', EVERY_MS, (stopping) => this.announceAll(stopping));
  }

  async announceAll(stopping?: AbortSignal): Promise<void> {
    while (!stopping?.aborted && (await announceCounts(this.pool, BATCH)) === BATCH) {}
  }

  async onApplicationShutdown(): Promise<void> {
    await this.announcing?.stop();
  }
}
