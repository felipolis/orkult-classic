import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';

const HOUR_MS = 60 * 60 * 1000;

/** Throws away sessions and links that no longer open anything. */
@Injectable()
export class ExpiredRowsCleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private cleaning?: Repetition;

  constructor(private readonly pool: Pool) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat(ExpiredRowsCleaner.name, HOUR_MS, () => this.clean());
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }

  async clean(): Promise<void> {
    for (const table of ['sessions', 'password_resets', 'sign_ups']) {
      await this.pool.query(`DELETE FROM ${table} WHERE expires_at <= now()`);
    }
  }
}
