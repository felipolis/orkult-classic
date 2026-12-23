import { randomUUIDv7 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { LatestComment, PhotoComment } from '@orkult/contracts/media';
import { LATEST_COMMENTS } from '@orkult/contracts/media-rules';
import { render } from '@orkult/formatting';
import { Cassandra } from '@orkult/service-kit';
import { types } from 'cassandra-driver';
import { Pool } from 'pg';

/** A photo page shows this many, the newest first; the older ones are a link away [inferred]. */
const SHOWN = 20;
/** How many rows are read at a time from what someone wrote. */
const BATCH = 500;
/** Places read for the home page: enough to fill it when some comments were taken away since. */
const LATEST_READ = 50;

const person = (id: string) => types.Long.fromString(id);
const uuid = (id: string) => types.Uuid.fromString(id);

/** The moment, in milliseconds, written in the first 48 bits of a version 7 uuid. */
function writtenAt(commentId: string): number {
  return Number.parseInt(commentId.replaceAll('-', '').slice(0, 12), 16);
}

function commentOf(row: types.Row): PhotoComment {
  const id = row.get('comment_id').toString();
  return {
    id,
    authorId: row.get('author_id').toString(),
    // Styles and smileys, never HTML: a photo may be seen by everyone.
    html: render(row.get('text'), false),
    writtenAt: writtenAt(id),
  };
}

/** Where photo comments are kept. Who may write or remove one is the photos' business. */
@Injectable()
export class CommentsService {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly pool: Pool,
  ) {}

  private get client() {
    return this.cassandra.client;
  }

  /** A page of them, written before one of them or the newest, and whether older ones remain. */
  async of(
    photoId: string,
    before: string | undefined,
  ): Promise<{ comments: PhotoComment[]; olderComments: boolean; commentTotal: number }> {
    const from = before ? [uuid(before)] : [];
    const [{ rows }, counted] = await Promise.all([
      this.client.execute(
        `SELECT comment_id, author_id, text FROM comments_by_photo
         WHERE photo_id = ? ${before ? 'AND comment_id < ?' : ''} LIMIT ?`,
        [uuid(photoId), ...from, SHOWN + 1],
        { prepare: true },
      ),
      this.client.execute(
        'SELECT count(*) AS total FROM comments_by_photo WHERE photo_id = ?',
        [uuid(photoId)],
        { prepare: true },
      ),
    ]);
    return {
      comments: rows.slice(0, SHOWN).map(commentOf),
      olderComments: rows.length > SHOWN,
      commentTotal: Number(counted.first()?.get('total') ?? 0),
    };
  }

  /**
   * The latest comments of others on this person's photos, without those taken away since. The
   * comments of a deleted photo are cleaned up some minutes after it: they are left out at once.
   */
  async latestFor(ownerId: string): Promise<LatestComment[]> {
    const { rows } = await this.client.execute(
      'SELECT comment_id, photo_id FROM latest_comments WHERE owner_id = ? LIMIT ?',
      [person(ownerId), LATEST_READ],
      { prepare: true },
    );
    const { rows: photos } = await this.pool.query<{ id: string }>(
      'SELECT id FROM photos WHERE id = ANY($1::uuid[])',
      [rows.map((row) => row.get('photo_id').toString())],
    );
    const stillThere = new Set(photos.map(({ id }) => id));
    const latest: LatestComment[] = [];
    for (const place of rows) {
      if (!stillThere.has(place.get('photo_id').toString())) continue;
      const found = await this.client.execute(
        `SELECT comment_id, author_id, text FROM comments_by_photo
         WHERE photo_id = ? AND comment_id = ?`,
        [place.get('photo_id'), place.get('comment_id')],
        { prepare: true },
      );
      const row = found.first();
      if (!row) continue;
      latest.push({ comment: commentOf(row), photoId: place.get('photo_id').toString() });
      if (latest.length === LATEST_COMMENTS) break;
    }
    return latest;
  }

  async write(
    photoId: string,
    ownerId: string,
    authorId: string,
    text: string,
  ): Promise<PhotoComment> {
    const id = randomUUIDv7();
    // Logged: both tables get it, or neither, so an erase by author always finds it.
    await this.client.batch(
      [
        {
          query:
            'INSERT INTO comments_by_photo (photo_id, comment_id, author_id, text) VALUES (?, ?, ?, ?)',
          params: [uuid(photoId), uuid(id), person(authorId), text],
        },
        {
          query:
            'INSERT INTO comments_by_author (author_id, photo_id, comment_id) VALUES (?, ?, ?)',
          params: [person(authorId), uuid(photoId), uuid(id)],
        },
        ...(authorId === ownerId
          ? []
          : [
              {
                query:
                  'INSERT INTO latest_comments (owner_id, comment_id, photo_id) VALUES (?, ?, ?)',
                params: [person(ownerId), uuid(id), uuid(photoId)],
              },
            ]),
      ],
      { prepare: true, logged: true },
    );
    return { id, authorId, html: render(text, false), writtenAt: writtenAt(id) };
  }

  async authorOf(photoId: string, commentId: string): Promise<string | undefined> {
    const { rows } = await this.client.execute(
      'SELECT author_id FROM comments_by_photo WHERE photo_id = ? AND comment_id = ?',
      [uuid(photoId), uuid(commentId)],
      { prepare: true },
    );
    return rows[0]?.get('author_id').toString();
  }

  async remove(
    photoId: string,
    ownerId: string,
    commentId: string,
    authorId: string,
  ): Promise<void> {
    await this.client.batch(
      [
        {
          query: 'DELETE FROM comments_by_photo WHERE photo_id = ? AND comment_id = ?',
          params: [uuid(photoId), uuid(commentId)],
        },
        {
          query:
            'DELETE FROM comments_by_author WHERE author_id = ? AND photo_id = ? AND comment_id = ?',
          params: [person(authorId), uuid(photoId), uuid(commentId)],
        },
        {
          query: 'DELETE FROM latest_comments WHERE owner_id = ? AND comment_id = ?',
          params: [person(ownerId), uuid(commentId)],
        },
      ],
      { prepare: true, logged: true },
    );
  }

  /** The photo is gone: every comment on it goes, from both tables. */
  async removeAllOn(photoId: string): Promise<void> {
    await this.eachRow(
      'SELECT comment_id, author_id FROM comments_by_photo WHERE photo_id = ?',
      [uuid(photoId)],
      (row) =>
        this.client.execute(
          'DELETE FROM comments_by_author WHERE author_id = ? AND photo_id = ? AND comment_id = ?',
          [row.get('author_id'), uuid(photoId), row.get('comment_id')],
          { prepare: true },
        ),
    );
    await this.client.execute('DELETE FROM comments_by_photo WHERE photo_id = ?', [uuid(photoId)], {
      prepare: true,
    });
  }

  /** Someone left Orkult: what they wrote on any photo goes, and the list for their home page. */
  async erasePerson(authorId: string): Promise<void> {
    await this.eachRow(
      'SELECT photo_id, comment_id FROM comments_by_author WHERE author_id = ?',
      [person(authorId)],
      (row) =>
        this.client.execute(
          'DELETE FROM comments_by_photo WHERE photo_id = ? AND comment_id = ?',
          [row.get('photo_id'), row.get('comment_id')],
          { prepare: true },
        ),
    );
    for (const table of ['comments_by_author WHERE author_id', 'latest_comments WHERE owner_id']) {
      await this.client.execute(`DELETE FROM ${table} = ?`, [person(authorId)], { prepare: true });
    }
  }

  private async eachRow(
    query: string,
    params: unknown[],
    handle: (row: types.Row) => Promise<unknown>,
  ): Promise<void> {
    let pageState: string | undefined;
    do {
      const result = await this.client.execute(query, params, {
        prepare: true,
        fetchSize: BATCH,
        pageState,
      });
      for (const row of result.rows) await handle(row);
      pageState = result.pageState;
    } while (pageState);
  }
}
