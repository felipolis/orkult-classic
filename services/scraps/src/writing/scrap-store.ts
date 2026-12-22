import { Injectable } from '@nestjs/common';
import { Cassandra } from '@orkult/service-kit';
import { types } from 'cassandra-driver';
import { person, scrap } from '../scraps/ids.js';
import type { ScrapRow } from '../scraps/scrap-row.js';

/**
 * Writes and removes a scrap in all its tables. Each step may run twice, or at the same time
 * from two places, and the scrap is still there once and counted once: the row of the page is
 * the one that decides, with a lock only one of them wins.
 */
@Injectable()
export class ScrapStore {
  constructor(private readonly cassandra: Cassandra) {}

  private get client() {
    return this.cassandra.client;
  }

  /** Puts the scrap in its place, unless it was deleted or one of the two has left. */
  async store(row: ScrapRow): Promise<void> {
    if (await this.isGone(row)) return;
    await this.touch(row.ownerId);
    const created = await this.client.execute(
      `INSERT INTO by_owner (owner_id, scrap_id, author_id, text, rich, root_id, hidden, photo_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) IF NOT EXISTS`,
      [
        person(row.ownerId),
        scrap(row.scrapId),
        person(row.authorId),
        row.text,
        row.rich,
        scrap(row.rootId),
        row.hidden,
        photoOf(row),
      ],
    );
    await Promise.all([
      this.client.execute(
        `INSERT INTO by_thread (root_id, scrap_id, owner_id, author_id, text, rich, hidden, photo_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          scrap(row.rootId),
          scrap(row.scrapId),
          person(row.ownerId),
          person(row.authorId),
          row.text,
          row.rich,
          row.hidden,
          photoOf(row),
        ],
      ),
      this.client.execute(
        'INSERT INTO by_author (author_id, scrap_id, owner_id, root_id) VALUES (?, ?, ?, ?)',
        [person(row.authorId), scrap(row.scrapId), person(row.ownerId), scrap(row.rootId)],
      ),
    ]);
    if (created.wasApplied()) await this.count(row, 1);
    // A deletion, or someone leaving, may have passed between the first look and the writing.
    if (await this.isGone(row)) await this.remove(row);
  }

  /** Takes the scrap out of every table. Only the one that really removes it discounts it. */
  async remove(row: ScrapRow): Promise<void> {
    await this.touch(row.ownerId);
    const removed = await this.client.execute(
      'DELETE FROM by_owner WHERE owner_id = ? AND scrap_id = ? IF EXISTS',
      [person(row.ownerId), scrap(row.scrapId)],
    );
    await Promise.all([
      this.client.execute('DELETE FROM by_thread WHERE root_id = ? AND scrap_id = ?', [
        scrap(row.rootId),
        scrap(row.scrapId),
      ]),
      this.client.execute('DELETE FROM by_author WHERE author_id = ? AND scrap_id = ?', [
        person(row.authorId),
        scrap(row.scrapId),
      ]),
    ]);
    // A scrapbook being erased has no counter to bring back.
    if (removed.wasApplied() && !(await this.isErased(row.ownerId))) await this.count(row, -1);
  }

  /** Marked first: a copy of its event that arrives late finds the mark and writes nothing. */
  async markDeleted(scrapId: string): Promise<void> {
    await this.client.execute('INSERT INTO deleted (scrap_id) VALUES (?)', [scrap(scrapId)]);
  }

  /** A hidden scrap counts only for its author. */
  private async count(row: ScrapRow, change: number): Promise<void> {
    const by = types.Long.fromNumber(change);
    await (row.hidden
      ? this.client.execute(
          'UPDATE hidden_counts SET total = total + ? WHERE owner_id = ? AND author_id = ?',
          [by, person(row.ownerId), person(row.authorId)],
        )
      : this.client.execute('UPDATE counts SET total = total + ? WHERE owner_id = ?', [
          by,
          person(row.ownerId),
        ]));
  }

  /** Written before the page changes, so the counter check knows to leave it alone. */
  private async touch(ownerId: string): Promise<void> {
    await this.client.execute(
      'UPDATE page_changes SET changed_at = toTimestamp(now()) WHERE owner_id = ?',
      [person(ownerId)],
    );
  }

  /** Whether any of these people left Orkult. */
  async isErased(...userIds: string[]): Promise<boolean> {
    const { rowLength } = await this.client.execute(
      'SELECT user_id FROM erased_users WHERE user_id IN ?',
      [userIds.map(person)],
    );
    return rowLength > 0;
  }

  private async isGone(row: ScrapRow): Promise<boolean> {
    const [deleted, erased] = await Promise.all([
      this.client.execute('SELECT scrap_id FROM deleted WHERE scrap_id = ?', [scrap(row.scrapId)]),
      this.client.execute('SELECT user_id FROM erased_users WHERE user_id IN ?', [
        [person(row.ownerId), person(row.authorId)],
      ]),
    ]);
    return deleted.rowLength > 0 || erased.rowLength > 0;
  }
}

/** No photo is written as null: Cassandra keeps no value for it. */
function photoOf(row: ScrapRow): types.Uuid | null {
  return row.photoId ? types.Uuid.fromString(row.photoId) : null;
}
