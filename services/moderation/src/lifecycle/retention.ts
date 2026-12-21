import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Keeps each thing only as long as it is needed: a case six months from its decision, or from
 * its author leaving Orkult, whichever came later, unless held for the law; the record of the
 * staff five years.
 */
@Injectable()
export class Retention implements OnApplicationBootstrap, OnApplicationShutdown {
  private cleaning?: Repetition;

  constructor(private readonly pool: Pool) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat(Retention.name, DAY_MS, () => this.clean());
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }

  async clean(casesFor = '6 months', auditFor = '5 years'): Promise<void> {
    await this.pool.query(
      // greatest() skips a null: a case neither decided nor left behind stays.
      `DELETE FROM cases
       WHERE greatest(decided_at, author_left_at) < now() - $1::interval AND NOT held`,
      [casesFor],
    );
    await this.pool.query('DELETE FROM audit WHERE done_at < now() - $1::interval', [auditFor]);
  }
}
