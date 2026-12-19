import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { Cassandra, type Repetition, repeat } from '@orkult/service-kit';
import { types } from 'cassandra-driver';
import { scrapRow } from '../scraps/scrap-row.js';

const HOUR_MS = 60 * 60 * 1_000;
const BATCH = 500;
/** How long a page must go unchanged before its counters are checked. */
const QUIET_MS = 10 * 60 * 1_000;
/** The lease of the daily check, a little shorter than a day so the next one finds it free. */
const LEASE_S = 23 * 60 * 60;

type Counted = { shown: number; hiddenBy: Map<string, number> };

/**
 * A counter of Cassandra may be left one off when a writing stops halfway. Once a day, one copy
 * of the service checks each page's counters against its rows. Every writing marks the page
 * before it begins, so a page that changed recently, or during the check, waits for the next
 * day: a scrap in the middle of being written is never counted twice.
 */
@Injectable()
export class CounterCheck implements OnApplicationBootstrap, OnApplicationShutdown {
  private checking?: Repetition;

  constructor(private readonly cassandra: Cassandra) {}

  private get client() {
    return this.cassandra.client;
  }

  onApplicationBootstrap(): void {
    // Every copy looks each hour; the lease lets one of them do it, once a day.
    this.checking = repeat('Counters', HOUR_MS, async (stopping) => {
      if (await this.lease()) await this.checkAll(stopping);
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.checking?.stop();
  }

  async checkAll(stopping?: AbortSignal, quietMs = QUIET_MS): Promise<void> {
    let pageState: string | undefined;
    do {
      const result = await this.client.execute(
        'SELECT owner_id, changed_at FROM page_changes',
        [],
        {
          fetchSize: BATCH,
          pageState,
        },
      );
      for (const row of result.rows) {
        if (stopping?.aborted) return;
        const changedAt: Date | null = row.get('changed_at');
        if (changedAt && Date.now() - changedAt.getTime() >= quietMs) {
          await this.check(row.get('owner_id'), changedAt);
        }
      }
      pageState = result.pageState;
    } while (pageState);
  }

  private async lease(): Promise<boolean> {
    const result = await this.client.execute(
      `INSERT INTO leases (name, holder) VALUES ('counter-check', uuid()) IF NOT EXISTS
       USING TTL ${LEASE_S}`,
    );
    return result.wasApplied();
  }

  private async check(owner: types.Long, changedAt: Date): Promise<void> {
    const counted = await this.countRows(owner);
    const { rows } = await this.client.execute(
      'SELECT changed_at FROM page_changes WHERE owner_id = ?',
      [owner],
    );
    if (rows[0]?.get('changed_at')?.getTime() !== changedAt.getTime()) return;
    await Promise.all([
      this.fixShown(owner, counted.shown),
      this.fixHidden(owner, counted.hiddenBy),
    ]);
  }

  private async countRows(owner: types.Long): Promise<Counted> {
    const counted: Counted = { shown: 0, hiddenBy: new Map() };
    let pageState: string | undefined;
    do {
      const result = await this.client.execute(
        'SELECT * FROM by_owner WHERE owner_id = ?',
        [owner],
        { fetchSize: BATCH, pageState },
      );
      for (const row of result.rows.map(scrapRow)) {
        if (!row.hidden) counted.shown += 1;
        else counted.hiddenBy.set(row.authorId, (counted.hiddenBy.get(row.authorId) ?? 0) + 1);
      }
      pageState = result.pageState;
    } while (pageState);
    return counted;
  }

  private async fixShown(owner: types.Long, shown: number): Promise<void> {
    const { rows } = await this.client.execute('SELECT total FROM counts WHERE owner_id = ?', [
      owner,
    ]);
    const counter = Number(rows[0]?.get('total') ?? 0);
    if (counter === shown) return;
    await this.client.execute('UPDATE counts SET total = total + ? WHERE owner_id = ?', [
      types.Long.fromNumber(shown - counter),
      owner,
    ]);
  }

  private async fixHidden(owner: types.Long, hiddenBy: Map<string, number>): Promise<void> {
    const { rows } = await this.client.execute(
      'SELECT author_id, total FROM hidden_counts WHERE owner_id = ?',
      [owner],
    );
    const counters = new Map(
      rows.map((row) => [String(row.get('author_id')), Number(row.get('total'))]),
    );
    const authors = new Set([...counters.keys(), ...hiddenBy.keys()]);
    await Promise.all(
      [...authors].map(async (author) => {
        const change = (hiddenBy.get(author) ?? 0) - (counters.get(author) ?? 0);
        if (change === 0) return;
        await this.client.execute(
          'UPDATE hidden_counts SET total = total + ? WHERE owner_id = ? AND author_id = ?',
          [types.Long.fromNumber(change), owner, types.Long.fromString(author)],
        );
      }),
    );
  }
}
