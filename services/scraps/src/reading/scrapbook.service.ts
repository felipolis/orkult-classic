import { Injectable } from '@nestjs/common';
import type { ListScrapsRequest, ListScrapsResponse, Scrap } from '@orkult/contracts/scraps';
import { Cassandra } from '@orkult/service-kit';
import type { types } from 'cassandra-driver';
import { person, scrap } from '../scraps/ids.js';
import { present } from '../scraps/present.js';
import { type ScrapRow, scrapRow, visibleTo } from '../scraps/scrap-row.js';

/** A conversation longer than this shows its beginning. */
const LONGEST_CONVERSATION = 500;

type Page = NonNullable<ListScrapsRequest['page']>;

/** Reads the scrapbooks. Each page is one slice of one partition, already in order. */
@Injectable()
export class ScrapbookService {
  constructor(private readonly cassandra: Cassandra) {}

  private get client() {
    return this.cassandra.client;
  }

  async list(
    viewerId: string,
    ownerId: string,
    size: number,
    page: Page,
  ): Promise<Omit<ListScrapsResponse, 'mayWrite'>> {
    const total = await this.count(ownerId, viewerId);
    const owner = person(ownerId);
    const read = async (): Promise<{ rows: ScrapRow[]; hasNewer: boolean; hasOlder: boolean }> => {
      switch (page.$case) {
        case 'newest': {
          const { rows, more } = await this.visible(viewerId, size, 'WHERE owner_id = ?', [owner]);
          return { rows, hasNewer: false, hasOlder: more };
        }
        case 'olderThan': {
          const { rows, more } = await this.visible(
            viewerId,
            size,
            'WHERE owner_id = ? AND scrap_id < ?',
            [owner, scrap(page.value)],
          );
          return { rows, hasNewer: true, hasOlder: more };
        }
        case 'newerThan': {
          const { rows, more } = await this.visible(
            viewerId,
            size,
            'WHERE owner_id = ? AND scrap_id > ? ORDER BY scrap_id ASC',
            [owner, scrap(page.value)],
          );
          return { rows: rows.reverse(), hasNewer: more, hasOlder: true };
        }
        case 'oldest': {
          // The last page holds what is left over, so every other page stays full.
          const leftOver = total % size || size;
          const { rows, more } = await this.visible(
            viewerId,
            leftOver,
            'WHERE owner_id = ? ORDER BY scrap_id ASC',
            [owner],
          );
          return { rows: rows.reverse(), hasNewer: more, hasOlder: false };
        }
      }
    };
    const { rows, hasNewer, hasOlder } = await read();
    const scraps = await Promise.all(
      rows.map(async (row) => present(row, viewerId, await this.inConversation(row, viewerId))),
    );
    return { scraps, total, hasNewer, hasOlder, closed: false };
  }

  async conversation(viewerId: string, rootId: string): Promise<Scrap[]> {
    const { rows } = await this.client.execute(
      `SELECT * FROM by_thread WHERE root_id = ? LIMIT ${LONGEST_CONVERSATION}`,
      [scrap(rootId)],
    );
    return rows
      .map(scrapRow)
      .filter(visibleTo(viewerId))
      .map((row) => present(row, viewerId, true));
  }

  /** What the viewer sees: the page's count, and the scraps only the viewer sees on it. */
  async count(ownerId: string, viewerId: string): Promise<number> {
    const owner = person(ownerId);
    const [shown, hidden] = await Promise.all([
      this.client.execute('SELECT total FROM counts WHERE owner_id = ?', [owner]),
      viewerId === ownerId
        ? undefined
        : this.client.execute(
            'SELECT total FROM hidden_counts WHERE owner_id = ? AND author_id = ?',
            [owner, person(viewerId)],
          ),
    ]);
    const totalOf = (rows?: types.Row[]) => Math.max(0, Number(rows?.[0]?.get('total') ?? 0));
    return totalOf(shown.rows) + totalOf(hidden?.rows);
  }

  /** Up to "size" scraps the viewer may see, and whether there are more after them. */
  private async visible(
    viewerId: string,
    size: number,
    where: string,
    params: unknown[],
  ): Promise<{ rows: ScrapRow[]; more: boolean }> {
    const found: ScrapRow[] = [];
    let pageState: string | undefined;
    do {
      const result = await this.client.execute(`SELECT * FROM by_owner ${where}`, params, {
        fetchSize: size + 1,
        pageState,
      });
      found.push(...result.rows.map(scrapRow).filter(visibleTo(viewerId)));
      if (found.length > size) return { rows: found.slice(0, size), more: true };
      pageState = result.pageState;
    } while (pageState);
    return { rows: found, more: false };
  }

  /** An answer always belongs to a conversation; a first scrap, once someone answered it. */
  private async inConversation(row: ScrapRow, viewerId: string): Promise<boolean> {
    if (row.rootId !== row.scrapId) return true;
    const { rows } = await this.client.execute(
      'SELECT * FROM by_thread WHERE root_id = ? LIMIT 5',
      [scrap(row.rootId)],
    );
    return rows
      .map(scrapRow)
      .filter(visibleTo(viewerId))
      .some(({ scrapId }) => scrapId !== row.scrapId);
  }
}
