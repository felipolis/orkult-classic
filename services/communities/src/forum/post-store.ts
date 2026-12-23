import { Injectable } from '@nestjs/common';
import { Cassandra } from '@orkult/service-kit';
import { types } from 'cassandra-driver';

/** How many rows are read at a time from a topic or a person that may have many. */
const BATCH = 500;

const person = (id: string) => types.Long.fromString(id);
const uuid = (id: string) => types.Uuid.fromString(id);

/** The moment, in milliseconds, written in the first 48 bits of a version 7 uuid. */
export function writtenAt(postId: string): number {
  return Number.parseInt(postId.replaceAll('-', '').slice(0, 12), 16);
}

/** Where a page of posts starts. */
export type Cursor =
  | { $case: 'first' }
  | { $case: 'last' }
  | { $case: 'after'; value: string }
  | { $case: 'before'; value: string };

/** A post as it is kept: its author is there even when nobody else may know. */
type KeptPost = {
  id: string;
  authorId: string;
  anonymous: boolean;
  text: string;
  writtenAt: number;
};

export type PostPage = { posts: KeptPost[]; moreBefore: boolean; moreAfter: boolean };

export type PostRef = { topicId: string; postId: string; authorId: string };

export type FoundPost = PostRef & { anonymous: boolean };

/** The posts of the forum in Cassandra. Who may write or remove one is the forum's business. */
@Injectable()
export class PostStore {
  constructor(private readonly cassandra: Cassandra) {}

  private get client() {
    return this.cassandra.client;
  }

  async write(
    { topicId, postId, authorId }: PostRef,
    text: string,
    anonymous: boolean,
  ): Promise<void> {
    // Logged: both tables get it, or neither, so an erase by author always finds it.
    await this.client.batch(
      [
        {
          query:
            'INSERT INTO posts_by_topic (topic_id, post_id, author_id, text, anonymous) VALUES (?, ?, ?, ?, ?)',
          params: [uuid(topicId), uuid(postId), person(authorId), text, anonymous],
        },
        {
          query:
            'INSERT INTO posts_by_author (author_id, topic_id, post_id, anonymous) VALUES (?, ?, ?, ?)',
          params: [person(authorId), uuid(topicId), uuid(postId), anonymous],
        },
      ],
      { prepare: true, logged: true },
    );
  }

  /**
   * A page of posts, the oldest first. Going forward or back, one more is read than shown, to
   * know whether there are more that way.
   */
  async page(topicId: string, cursor: Cursor, size: number): Promise<PostPage> {
    const forward = cursor.$case === 'first' || cursor.$case === 'after';
    const where =
      cursor.$case === 'after'
        ? 'AND post_id > ?'
        : cursor.$case === 'before'
          ? 'AND post_id < ?'
          : '';
    const params: unknown[] = [uuid(topicId)];
    if (cursor.$case === 'after' || cursor.$case === 'before') params.push(uuid(cursor.value));
    params.push(size + 1);
    const { rows } = await this.client.execute(
      `SELECT post_id, author_id, text, anonymous FROM posts_by_topic WHERE topic_id = ? ${where}
       ORDER BY post_id ${forward ? 'ASC' : 'DESC'} LIMIT ?`,
      params,
      { prepare: true },
    );
    const more = rows.length > size;
    const shown = rows.slice(0, size);
    if (!forward) shown.reverse();
    const posts = shown.map((row) => {
      const id = row.get('post_id').toString();
      return {
        id,
        authorId: row.get('author_id').toString(),
        anonymous: row.get('anonymous') === true,
        text: row.get('text'),
        writtenAt: writtenAt(id),
      };
    });
    return {
      posts,
      moreBefore: forward ? cursor.$case === 'after' : more,
      moreAfter: forward ? more : cursor.$case === 'before',
    };
  }

  async authorOf(topicId: string, postId: string): Promise<string | undefined> {
    const { rows } = await this.client.execute(
      'SELECT author_id FROM posts_by_topic WHERE topic_id = ? AND post_id = ?',
      [uuid(topicId), uuid(postId)],
      { prepare: true },
    );
    return rows[0]?.get('author_id').toString();
  }

  async remove({ topicId, postId, authorId }: PostRef): Promise<void> {
    await this.client.batch(
      [
        {
          query: 'DELETE FROM posts_by_topic WHERE topic_id = ? AND post_id = ?',
          params: [uuid(topicId), uuid(postId)],
        },
        {
          query: 'DELETE FROM posts_by_author WHERE author_id = ? AND topic_id = ? AND post_id = ?',
          params: [person(authorId), uuid(topicId), uuid(postId)],
        },
      ],
      { prepare: true, logged: true },
    );
  }

  /** Every post of a topic, the index of each author first. */
  async removeTopic(topicId: string): Promise<void> {
    const result = await this.client.execute(
      'SELECT post_id, author_id FROM posts_by_topic WHERE topic_id = ?',
      [uuid(topicId)],
      { prepare: true, fetchSize: BATCH },
    );
    for await (const row of result) {
      await this.client.execute(
        'DELETE FROM posts_by_author WHERE author_id = ? AND topic_id = ? AND post_id = ?',
        [row.get('author_id'), uuid(topicId), row.get('post_id')],
        { prepare: true },
      );
    }
    await this.client.execute('DELETE FROM posts_by_topic WHERE topic_id = ?', [uuid(topicId)], {
      prepare: true,
    });
  }

  /** Everything a person wrote, a batch at a time. */
  by(authorId: string): AsyncGenerator<FoundPost[]> {
    return this.found(
      'SELECT author_id, topic_id, post_id, anonymous FROM posts_by_author WHERE author_id = ?',
      person(authorId),
    );
  }

  /** Every post of a topic, a batch at a time. */
  of(topicId: string): AsyncGenerator<FoundPost[]> {
    return this.found(
      'SELECT author_id, topic_id, post_id, anonymous FROM posts_by_topic WHERE topic_id = ?',
      uuid(topicId),
    );
  }

  private async *found(query: string, key: unknown): AsyncGenerator<FoundPost[]> {
    const result = await this.client.execute(query, [key], { prepare: true, fetchSize: BATCH });
    let batch: FoundPost[] = [];
    for await (const row of result) {
      batch.push({
        topicId: row.get('topic_id').toString(),
        postId: row.get('post_id').toString(),
        authorId: row.get('author_id').toString(),
        anonymous: row.get('anonymous') === true,
      });
      if (batch.length === BATCH) {
        yield batch;
        batch = [];
      }
    }
    if (batch.length) yield batch;
  }
}
