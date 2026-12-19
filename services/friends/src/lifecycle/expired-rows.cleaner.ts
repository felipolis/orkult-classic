import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';
import { DAYS_BETWEEN_INVITATIONS } from '../invitations/invitations.service.js';
import { RelationCache } from '../relation/relation-cache.js';

const HOUR_MS = 60 * 60 * 1000;

/** Throws away requests nobody answered in 30 days, old invitation counts and old farewells. */
@Injectable()
export class ExpiredRowsCleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private cleaning?: Repetition;

  constructor(
    private readonly pool: Pool,
    private readonly cache: RelationCache,
  ) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat(ExpiredRowsCleaner.name, HOUR_MS, () => this.clean());
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }

  async clean(): Promise<void> {
    const { rows } = await this.pool.query<{ fromId: string; toId: string }>(
      `DELETE FROM requests WHERE expires_at <= now()
       RETURNING from_id::text AS "fromId", to_id::text AS "toId"`,
    );
    await this.cache.changed(...new Set(rows.flatMap(({ fromId, toId }) => [fromId, toId])));
    await this.pool.query("DELETE FROM erased_users WHERE erased_at < now() - interval '14 days'");
    await this.pool.query('DELETE FROM invitations WHERE day < current_date - 1');
    await this.pool.query(
      "DELETE FROM invited_addresses WHERE invited_at < now() - $1 * interval '1 day'",
      [DAYS_BETWEEN_INVITATIONS],
    );
  }
}
