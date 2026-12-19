import { Injectable } from '@nestjs/common';
import { Cassandra } from '@orkult/service-kit';
import type { types } from 'cassandra-driver';
import { person, scrap } from '../scraps/ids.js';
import { scrapRow } from '../scraps/scrap-row.js';
import { ScrapStore } from '../writing/scrap-store.js';

/** How many rows are read at a time from a scrapbook that may be very long. */
const BATCH = 500;

/** Someone left Orkult: their scrapbook goes, and so does everything they wrote on others'. */
@Injectable()
export class ErasePerson {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly store: ScrapStore,
  ) {}

  private get client() {
    return this.cassandra.client;
  }

  async erase(userId: string): Promise<void> {
    const user = person(userId);
    // First: from here on, nothing for or from this person is written again.
    await this.client.execute('INSERT INTO erased_users (user_id) VALUES (?)', [user]);

    await this.eachRow('SELECT * FROM by_owner WHERE owner_id = ?', [user], async (row) => {
      const own = scrapRow(row);
      await Promise.all([
        this.client.execute('DELETE FROM by_thread WHERE root_id = ? AND scrap_id = ?', [
          scrap(own.rootId),
          scrap(own.scrapId),
        ]),
        this.client.execute('DELETE FROM by_author WHERE author_id = ? AND scrap_id = ?', [
          person(own.authorId),
          scrap(own.scrapId),
        ]),
      ]);
    });
    await this.client.execute('DELETE FROM by_owner WHERE owner_id = ?', [user]);
    await Promise.all(
      ['counts', 'hidden_counts', 'page_changes'].map((table) =>
        this.client.execute(`DELETE FROM ${table} WHERE owner_id = ?`, [user]),
      ),
    );

    await this.eachRow('SELECT * FROM by_author WHERE author_id = ?', [user], async (written) => {
      const { rows } = await this.client.execute(
        'SELECT * FROM by_owner WHERE owner_id = ? AND scrap_id = ?',
        [written.get('owner_id'), written.get('scrap_id')],
      );
      if (rows[0]) await this.store.remove(scrapRow(rows[0]));
      await this.client.execute('DELETE FROM hidden_counts WHERE owner_id = ? AND author_id = ?', [
        written.get('owner_id'),
        user,
      ]);
    });
    await this.client.execute('DELETE FROM by_author WHERE author_id = ?', [user]);
  }

  private async eachRow(
    query: string,
    params: unknown[],
    handle: (row: types.Row) => Promise<void>,
  ): Promise<void> {
    let pageState: string | undefined;
    do {
      const result = await this.client.execute(query, params, { fetchSize: BATCH, pageState });
      for (const row of result.rows) await handle(row);
      pageState = result.pageState;
    } while (pageState);
  }
}
