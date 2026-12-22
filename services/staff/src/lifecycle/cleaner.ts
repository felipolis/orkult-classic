import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';
import { ACTIVE_SESSION } from '../sessions/sessions.service.js';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Throws away the sessions that ended and the record past its five years, and forgets who was
 * removed once nothing in the record names them. A link past its time stays, to say so in the
 * list of the team, until another one takes its place.
 */
@Injectable()
export class Cleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private cleaning?: Repetition;

  constructor(private readonly pool: Pool) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat(Cleaner.name, HOUR_MS, () => this.clean());
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }

  async clean(): Promise<void> {
    await this.pool.query(`DELETE FROM sessions WHERE NOT (${ACTIVE_SESSION})`);
    await this.pool.query("DELETE FROM record WHERE done_at < now() - interval '5 years'");
    await this.pool.query(
      `DELETE FROM members WHERE removed_at < now() - interval '5 years'
         AND NOT EXISTS (SELECT FROM record WHERE members.id IN (staff_id, about_id))`,
    );
  }
}
