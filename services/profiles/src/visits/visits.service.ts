import { Injectable } from '@nestjs/common';
import { LAST_WEEK_DAYS, RECENT_VISITORS, VISITS_KEPT_DAYS } from '@orkult/contracts/people-rules';
import { Cassandra } from '@orkult/service-kit';
import { types } from 'cassandra-driver';
import { Pool } from 'pg';

const DAY_MS = 24 * 60 * 60 * 1_000;

type Views = { views: number; viewsLastWeek: number; viewsYesterday: number };
type Built = Views & { visitorIds: string[] };

/**
 * "Visualizações de seu perfil" and "Seus visitantes recentes". Every visit of somebody else is
 * written as it happens; what the owner sees is made again once a day, as in 2008, from the
 * visits of the days before: the ten most recent visitors, each once. Whoever hides their visits
 * is counted in the views but never named, and sees no names on their own page.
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
    const named = (await this.hiding([visitorId])).size === 0;
    await Promise.all([
      named &&
        this.client.execute(
          'UPDATE visits SET visited_at = ? WHERE owner_id = ? AND day = ? AND visitor_id = ?',
          [now, ownerId, dayOf(now), visitorId],
        ),
      this.client.execute('UPDATE view_counts SET views = views + 1 WHERE owner_id = ?', [ownerId]),
      this.client.execute(
        'UPDATE daily_view_counts SET views = views + 1 WHERE owner_id = ? AND day = ?',
        [ownerId, dayOf(now)],
      ),
    ]);
    // Written first, looked at after: an erasing that began meanwhile deletes after this write,
    // and one that ended before is seen here, so no visit outlives the profile.
    const { rowCount } = await this.pool.query('SELECT FROM general WHERE user_id = $1', [ownerId]);
    if (!rowCount) await this.erase(ownerId);
  }

  /** As of the end of yesterday. */
  async recent(
    ownerId: string,
    now = new Date(),
  ): Promise<Built & { hidesVisits: boolean; countedSince: Date | undefined }> {
    const [{ visitorIds, ...views }, { rows }] = await Promise.all([
      this.built(ownerId, now),
      this.pool.query<{ hidesVisits: boolean; madeAt: Date }>(
        `SELECT hides_visits AS "hidesVisits", terms_accepted_at AS "madeAt"
         FROM general WHERE user_id = $1`,
        [ownerId],
      ),
    ]);
    const hidesVisits = rows[0]?.hidesVisits ?? false;
    // Someone who began hiding today leaves the list at once, not tomorrow.
    const hiding = await this.hiding(visitorIds);
    return {
      ...views,
      visitorIds: hidesVisits ? [] : visitorIds.filter((id) => !hiding.has(id)),
      hidesVisits,
      countedSince: rows[0]?.madeAt,
    };
  }

  async setHides(userId: string, hides: boolean): Promise<void> {
    await this.pool.query('UPDATE general SET hides_visits = $2 WHERE user_id = $1', [
      userId,
      hides,
    ]);
  }

  /** The list and the numbers of today, made on the first look of the day; two at once agree. */
  private async built(ownerId: string, now: Date): Promise<Built> {
    const today = dayOf(now);
    const { rows } = await this.client.execute(
      `SELECT built_on, visitor_ids, views, views_last_week, views_yesterday
       FROM recent_visitors WHERE owner_id = ?`,
      [ownerId],
    );
    const kept = rows[0];
    if (kept && kept.get('built_on')?.toString() === today.toString()) {
      return {
        views: Number(kept.get('views') ?? 0),
        viewsLastWeek: Number(kept.get('views_last_week') ?? 0),
        viewsYesterday: Number(kept.get('views_yesterday') ?? 0),
        visitorIds: (kept.get('visitor_ids') ?? []).map(String),
      };
    }
    const [visitorIds, views] = await Promise.all([
      this.visitorsBefore(ownerId, now),
      this.viewsBefore(ownerId, now),
    ]);
    await Promise.all([
      this.client.execute(
        `UPDATE recent_visitors
         SET built_on = ?, visitor_ids = ?, views = ?, views_last_week = ?, views_yesterday = ?
         WHERE owner_id = ?`,
        [
          today,
          visitorIds,
          types.Long.fromNumber(views.views),
          types.Long.fromNumber(views.viewsLastWeek),
          types.Long.fromNumber(views.viewsYesterday),
          ownerId,
        ],
      ),
      this.client.execute('DELETE FROM daily_view_counts WHERE owner_id = ? AND day < ?', [
        ownerId,
        daysBefore(now, LAST_WEEK_DAYS),
      ]),
    ]);
    return { ...views, visitorIds };
  }

  /** Everything about this person's visitors. Visits they paid others go with their 30 days. */
  async erase(ownerId: string, now = new Date()): Promise<void> {
    const days = Array.from({ length: VISITS_KEPT_DAYS + 1 }, (_, back) => daysBefore(now, back));
    await Promise.all([
      ...days.map((day) =>
        this.client.execute('DELETE FROM visits WHERE owner_id = ? AND day = ?', [ownerId, day]),
      ),
      this.client.execute('DELETE FROM view_counts WHERE owner_id = ?', [ownerId]),
      this.client.execute('DELETE FROM daily_view_counts WHERE owner_id = ?', [ownerId]),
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
      // Visits paid before their owner began to hide them.
      const hiding = await this.hiding(latestFirst.map(({ id }) => id));
      for (const { id } of latestFirst) {
        if (found.length < RECENT_VISITORS && !found.includes(id) && !hiding.has(id))
          found.push(id);
      }
    }
    return found;
  }

  /** Who among these hides their visits. */
  private async hiding(userIds: string[]): Promise<Set<string>> {
    if (!userIds.length) return new Set();
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT user_id::text AS id FROM general WHERE user_id = ANY($1::bigint[]) AND hides_visits',
      [userIds],
    );
    return new Set(rows.map(({ id }) => id));
  }

  /** The views until the end of yesterday: those of today wait for tomorrow, like the visitors. */
  private async viewsBefore(ownerId: string, now: Date): Promise<Views> {
    const [total, daily] = await Promise.all([
      this.client.execute('SELECT views FROM view_counts WHERE owner_id = ?', [ownerId]),
      this.client.execute(
        'SELECT day, views FROM daily_view_counts WHERE owner_id = ? AND day >= ?',
        [ownerId, daysBefore(now, LAST_WEEK_DAYS)],
      ),
    ]);
    const byDay = new Map(
      daily.rows.map((row) => [String(row.get('day')), Number(row.get('views'))]),
    );
    const on = (back: number) => byDay.get(String(daysBefore(now, back))) ?? 0;
    let viewsLastWeek = 0;
    for (let back = 1; back <= LAST_WEEK_DAYS; back++) viewsLastWeek += on(back);
    return {
      views: Math.max(0, Number(total.rows[0]?.get('views') ?? 0) - on(0)),
      viewsLastWeek,
      viewsYesterday: on(1),
    };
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
