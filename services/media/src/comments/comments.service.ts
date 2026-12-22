import { randomUUIDv7 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { PhotoComment } from '@orkult/contracts/media';
import { render } from '@orkult/formatting';
import { Cassandra } from '@orkult/service-kit';
import { types } from 'cassandra-driver';

/** A photo page shows this many, the newest first; the older ones are a link away [inferred]. */
const SHOWN = 20;
/** How many rows are read at a time from what someone wrote. */
const BATCH = 500;

const person = (id: string) => types.Long.fromString(id);
const uuid = (id: string) => types.Uuid.fromString(id);

/** The moment, in milliseconds, written in the first 48 bits of a version 7 uuid. */
function writtenAt(commentId: string): number {
  return Number.parseInt(commentId.replaceAll('-', '').slice(0, 12), 16);
}

/** Where photo comments are kept. Who may write or remove one is the photos' business. */
@Injectable()
export class CommentsService {
  constructor(private readonly cassandra: Cassandra) {}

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
    const comments = rows.slice(0, SHOWN).map((row) => {
      const id = row.get('comment_id').toString();
      return {
        id,
        authorId: row.get('author_id').toString(),
        // Styles and smileys, never HTML: a photo may be seen by everyone.
        html: render(row.get('text'), false),
        writtenAt: writtenAt(id),
      };
    });
    return {
      comments,
      olderComments: rows.length > SHOWN,
      commentTotal: Number(counted.first()?.get('total') ?? 0),
    };
  }

  async write(photoId: string, authorId: string, text: string): Promise<PhotoComment> {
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

  async remove(photoId: string, commentId: string, authorId: string): Promise<void> {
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

  /** Someone left Orkult: what they wrote on any photo goes. */
  async eraseAuthor(authorId: string): Promise<void> {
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
    await this.client.execute(
      'DELETE FROM comments_by_author WHERE author_id = ?',
      [person(authorId)],
      { prepare: true },
    );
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
