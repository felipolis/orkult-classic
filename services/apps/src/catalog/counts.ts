import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { Pool } from 'pg';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Every hour: how many people have each app and how they rate it, so "mais popular" keeps its
 * order for an hour and adding an app never waits on one busy row; and the daily limits forget
 * what is older than a day.
 */
@Injectable()
export class Counts implements OnApplicationBootstrap, OnApplicationShutdown {
  private counting?: Repetition;

  constructor(private readonly pool: Pool) {}

  onApplicationBootstrap(): void {
    this.counting = repeat(Counts.name, HOUR_MS, () => this.count());
  }

  async count(): Promise<void> {
    await this.pool.query(
      `UPDATE apps a SET users = c.users, rating_sum = c.rating_sum, ratings = c.ratings
       FROM (
         SELECT a.id,
           (SELECT count(*) FROM additions d WHERE d.app_id = a.id) AS users,
           coalesce((SELECT sum(stars) FROM reviews r WHERE r.app_id = a.id), 0) AS rating_sum,
           (SELECT count(*) FROM reviews r WHERE r.app_id = a.id) AS ratings
         FROM apps a WHERE a.state <> 'taken_down'
       ) c
       WHERE a.id = c.id
         AND (a.users, a.rating_sum, a.ratings) IS DISTINCT FROM (c.users, c.rating_sum, c.ratings)`,
    );
    await this.pool.query(`DELETE FROM activities WHERE posted_at < now() - interval '1 day'`);
    await this.pool.query(`DELETE FROM app_messages WHERE sent_at < now() - interval '1 day'`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.counting?.stop();
  }
}
