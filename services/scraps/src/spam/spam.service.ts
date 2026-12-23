import { Injectable } from '@nestjs/common';
import { contentKey, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { ContentKind, Report } from '@orkult/contracts/reports';
import type { Scrap } from '@orkult/contracts/scraps';
import { spamReport } from '@orkult/contracts/spam-report';
import { render } from '@orkult/formatting';
import { Cassandra, LiveNotices } from '@orkult/service-kit';
import type { types } from 'cassandra-driver';
import { person, scrap, sentAt } from '../scraps/ids.js';
import { type ScrapRow, scrapRow } from '../scraps/scrap-row.js';
import { ScrapEvents } from '../writing/scrap-events.js';
import { ScrapStore } from '../writing/scrap-store.js';

/** How many the folder shows. */
const MAX_SPAM_SHOWN = 300;

/** The "spam" folder: what the owner reported, out of the page and on its way to the staff. */
@Injectable()
export class SpamService {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly store: ScrapStore,
    private readonly events: ScrapEvents,
    private readonly live: LiveNotices,
  ) {}

  private get client() {
    return this.cassandra.client;
  }

  /**
   * The report goes first: if Kafka cannot keep it, nothing moves and the owner tries again.
   * It carries the scrap's id, so a second try is the same report.
   */
  async report(ownerId: string, scrapIds: string[]): Promise<number> {
    const reported = await Promise.all(
      [...new Set(scrapIds)].map(async (scrapId) => {
        const { rows } = await this.client.execute(
          'SELECT * FROM by_owner WHERE owner_id = ? AND scrap_id = ?',
          [person(ownerId), scrap(scrapId)],
        );
        const row = rows[0] && scrapRow(rows[0]);
        if (!row || row.authorId === ownerId) return undefined;
        await this.events.send({
          topic: REPORTS_TOPIC,
          key: contentKey(ContentKind.CONTENT_KIND_SCRAP, scrapId),
          id: scrapId,
          payload: Report.encode(
            spamReport({
              kind: ContentKind.CONTENT_KIND_SCRAP,
              id: row.scrapId,
              placeId: row.ownerId,
              authorId: row.authorId,
              reporterId: row.ownerId,
              text: row.text,
            }),
          ).finish(),
        });
        await this.keep(row);
        await this.store.markDeleted(scrapId);
        await this.store.remove(row);
        return row;
      }),
    );
    const gone = reported.filter((row) => row !== undefined);
    // The owner's other open pages show the new number too; a hidden scrap was never on them.
    if (gone.some(({ hidden }) => !hidden)) await this.live.tell(ownerId, { changed: 'scraps' });
    return gone.length;
  }

  /** The newest first; the older ones show once these are deleted. */
  async list(ownerId: string): Promise<Scrap[]> {
    const { rows } = await this.client.execute(
      'SELECT * FROM spam WHERE owner_id = ? LIMIT ?',
      [person(ownerId), MAX_SPAM_SHOWN],
      { prepare: true },
    );
    return rows.map((row) => {
      const scrapId = row.get('scrap_id').toString();
      const photo = row.get('photo_id');
      return {
        id: scrapId,
        ownerId,
        authorId: row.get('author_id').toString(),
        html: render(row.get('text'), row.get('rich') === true),
        sentAt: sentAt(scrapId),
        rootId: scrapId,
        inConversation: false,
        deletable: true,
        ...(photo ? { photoId: photo.toString() } : {}),
      };
    });
  }

  /** By the owner, or by the staff when they remove it. */
  async delete(ownerId: string, scrapIds: string[]): Promise<void> {
    for (const scrapId of new Set(scrapIds)) {
      const { rows } = await this.client.execute(
        'SELECT author_id FROM spam WHERE owner_id = ? AND scrap_id = ?',
        [person(ownerId), scrap(scrapId)],
      );
      const author: types.Long | undefined = rows[0]?.get('author_id');
      if (!author) continue;
      await this.client.execute('DELETE FROM spam WHERE owner_id = ? AND scrap_id = ?', [
        person(ownerId),
        scrap(scrapId),
      ]);
      await this.client.execute(
        'DELETE FROM spam_by_author WHERE author_id = ? AND owner_id = ? AND scrap_id = ?',
        [author, person(ownerId), scrap(scrapId)],
      );
    }
  }

  /** Someone left: their folder goes, and what they wrote in the folders of others. */
  async erase(userId: string): Promise<void> {
    const user = person(userId);
    const { rows: own } = await this.client.execute(
      'SELECT scrap_id FROM spam WHERE owner_id = ?',
      [user],
    );
    await this.delete(
      userId,
      own.map((row) => row.get('scrap_id').toString()),
    );
    const { rows: written } = await this.client.execute(
      'SELECT owner_id, scrap_id FROM spam_by_author WHERE author_id = ?',
      [user],
    );
    for (const row of written) {
      await this.delete(row.get('owner_id').toString(), [row.get('scrap_id').toString()]);
    }
  }

  private async keep(row: ScrapRow): Promise<void> {
    await this.client.execute(
      `INSERT INTO spam (owner_id, scrap_id, author_id, text, rich, photo_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        person(row.ownerId),
        scrap(row.scrapId),
        person(row.authorId),
        row.text,
        row.rich,
        row.photoId ? scrap(row.photoId) : null,
      ],
    );
    await this.client.execute(
      'INSERT INTO spam_by_author (author_id, owner_id, scrap_id) VALUES (?, ?, ?)',
      [person(row.authorId), person(row.ownerId), scrap(row.scrapId)],
    );
    // An erasing that ran meanwhile did not find this one: it goes now.
    if (await this.store.isErased(row.ownerId, row.authorId)) {
      await this.delete(row.ownerId, [row.scrapId]);
    }
  }
}
