import { Injectable } from '@nestjs/common';
import { RECENT_VISITORS, VISITS_KEPT_DAYS } from '@orkult/contracts/people-rules';
import { Cassandra } from '@orkult/service-kit';
import { types } from 'cassandra-driver';
import { Pool } from 'pg';

const DAY_MS = 24 * 60 * 60 * 1_000;

/**
 * "Visualizações de seu perfil" and "Seus visitantes recentes". Every visit of somebody else is
 * written as it happens; what the owner sees is made again once a day, as in 2008, from the
 * visits of the days before: the ten most recent visitors, each once.
 */
@Injectable()
export class VisitsService {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly pool: Pool,
  ) {}

  private get client() {
    return this.cassandra.client;
  }

  async record(ownerId: string, visitorId: string, now = new Date()): Promise<void> {
    if (ownerId === visitorId) return;
    await Promise.all([
      this.client.execute(
        'UPDATE visits SET visited_at = ? WHERE owner_id = ? AND day = ? AND visitor_id = ?',
        [now, ownerId, dayOf(now), visitorId],
      ),
      this.client.execute('UPDATE view_counts SET views = views + 1 WHERE owner_id = ?', [ownerId]),
    ]);
    // Written first, looked at after: an erasing that began meanwhile deletes after this write,
    // and one that ended before is seen here, so no visit outlives the profile.
    const { rowCount } = await this.pool.query('SELECT FROM general WHERE user_id = $1', [ownerId]);
    if (!rowCount) await this.erase(ownerId);
  }

  /** As of the end of yesterday. Made again on the first look of each day; two at once agree. */
  async recent(
    ownerId: string,
    now = new Date(),
  ): Promise<{ views: number; visitorIds: string[] }> {
    const today = dayOf(now);
    const { rows } = await this.client.execute(
      'SELECT built_on, visitor_ids, views FROM recent_visitors WHERE owner_id = ?',
      [ownerId],
    );
    const kept = rows[0];
    if (kept && kept.get('built_on')?.toString() === today.toString()) {
      return {
        views: Number(kept.get('views') ?? 0),
        visitorIds: (kept.get('visitor_ids') ?? []).map(String),
      };
    }
    const [visitorIds, views] = await Promise.all([
      this.visitorsBefore(ownerId, now),
      this.views(ownerId),
    ]);
    await this.client.execute(
      'UPDATE recent_visitors SET built_on = ?, visitor_ids = ?, views = ? WHERE owner_id = ?',
      [today, visitorIds, types.Long.fromNumber(views), ownerId],
    );
    return { views, visitorIds };
  }

  /** Everything about this person's visitors. Visits they paid others go with their 30 days. */
  async erase(ownerId: string, now = new Date()): Promise<void> {
    const days = Array.from({ length: VISITS_KEPT_DAYS + 1 }, (_, back) => daysBefore(now, back));
    await Promise.all([
      ...days.map((day) =>
        this.client.execute('DELETE FROM visits WHERE owner_id = ? AND day = ?', [ownerId, day]),
      ),
      this.client.execute('DELETE FROM view_counts WHERE owner_id = ?', [ownerId]),
      this.client.execute('DELETE FROM recent_visitors WHERE owner_id = ?', [ownerId]),
    ]);
  }

  /** Day by day back from yesterday, until ten different visitors or the oldest kept day. */
  private async visitorsBefore(ownerId: string, now: Date): Promise<string[]> {
    const found: string[] = [];
    for (let back = 1; back <= VISITS_KEPT_DAYS && found.length < RECENT_VISITORS; back++) {
      const { rows } = await this.client.execute(
        'SELECT visitor_id, visited_at FROM visits WHERE owner_id = ? AND day = ?',
        [ownerId, daysBefore(now, back)],
      );
      const latestFirst = rows
        .map((row) => ({ id: String(row.get('visitor_id')), at: row.get('visited_at') as Date }))
        .sort((a, b) => b.at.getTime() - a.at.getTime());
      for (const { id } of latestFirst) {
        if (found.length < RECENT_VISITORS && !found.includes(id)) found.push(id);
      }
    }
    return found;
  }

  private async views(ownerId: string): Promise<number> {
    const { rows } = await this.client.execute('SELECT views FROM view_counts WHERE owner_id = ?', [
      ownerId,
    ]);
    return Number(rows[0]?.get('views') ?? 0);
  }
}

/** Days count in UTC, the same for every copy of the service. */
function dayOf(moment: Date): types.LocalDate {
  return new types.LocalDate(
    moment.getUTCFullYear(),
    moment.getUTCMonth() + 1,
    moment.getUTCDate(),
  );
}

function daysBefore(now: Date, back: number): types.LocalDate {
  return dayOf(new Date(now.getTime() - back * DAY_MS));
}
