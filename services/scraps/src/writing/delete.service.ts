import { Injectable } from '@nestjs/common';
import { Cassandra } from '@orkult/service-kit';
import { LiveNotices } from '../live/live-notices.js';
import { person, scrap } from '../scraps/ids.js';
import { scrapRow } from '../scraps/scrap-row.js';
import { ScrapStore } from './scrap-store.js';

/** Deleting is for good, as in 2008: there is no bin for scraps. */
@Injectable()
export class DeleteService {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly store: ScrapStore,
    private readonly live: LiveNotices,
  ) {}

  /** The owner of the page deletes any of them; anyone else, only what they wrote. */
  async delete(userId: string, ownerId: string, scrapIds: string[]): Promise<number> {
    const deleted = await Promise.all(
      [...new Set(scrapIds)].map(async (scrapId) => {
        const { rows } = await this.cassandra.client.execute(
          'SELECT * FROM by_owner WHERE owner_id = ? AND scrap_id = ?',
          [person(ownerId), scrap(scrapId)],
        );
        const row = rows[0] && scrapRow(rows[0]);
        if (!row || (userId !== row.ownerId && userId !== row.authorId)) return undefined;
        await this.store.markDeleted(scrapId);
        await this.store.remove(row);
        return row;
      }),
    );
    const gone = deleted.filter((row) => row !== undefined);
    // The owner's other open pages show the new number too; a hidden scrap was never on them.
    if (gone.some(({ hidden }) => !hidden)) await this.live.tell(ownerId, { changed: 'scraps' });
    return gone.length;
  }
}
