import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { Cassandra } from '@orkult/service-kit';
import type { types } from 'cassandra-driver';
import { bigintOf, blockOf, conversationOf, long, person, uuid } from '../ids.js';

/** A line as it is kept. */
export type StoredLine = { number: bigint; authorId: string; text: string; sentAt: Date };

/** What the first try of a line left: its author and text, and its number once it had one. */
export type Reservation = { authorId: string; text: string; number?: bigint; sentAt?: Date };

/** A line being numbered holds its id this long; a request that fell gives it up by then. */
const HOLD_SECONDS = 30;
/** Then the id is kept a day, for the tries of a page that lost the answer. */
const KEEP_SECONDS = 24 * 60 * 60;
/** Two people typing at once may both try the same number: the loser tries the next. */
const MOST_TRIES = 20;
/** Conversations asked about in one query. */
const AT_ONCE = 100;

/**
 * The lines of the conversations and what each side has seen of them. A number is given with a
 * lock only one request wins, so no two lines share one; a request that fell after taking one
 * leaves a gap, which nobody notices.
 */
@Injectable()
export class LineStore {
  constructor(private readonly cassandra: Cassandra) {}

  private get client() {
    return this.cassandra.client;
  }

  /** Holds the page's id for this line; or what an earlier try of it already left. */
  async reserve(
    conversationId: string,
    clientId: string,
    authorId: string,
    text: string,
  ): Promise<Reservation | undefined> {
    const result = await this.client.execute(
      `INSERT INTO client_ids (conversation_id, client_id, author_id, text)
       VALUES (?, ?, ?, ?) IF NOT EXISTS USING TTL ${HOLD_SECONDS}`,
      [conversationId, uuid(clientId), person(authorId), text],
    );
    if (result.wasApplied()) return undefined;
    const row = result.first();
    const number = row.get('number') as types.Long | null;
    const sentAt = row.get('sent_at') as Date | null;
    return {
      authorId: String(row.get('author_id') ?? ''),
      text: row.get('text') ?? '',
      ...(number ? { number: bigintOf(number), sentAt: sentAt ?? new Date() } : {}),
    };
  }

  /** The next number of the conversation, and the moment of its last line. */
  async nextNumber(conversationId: string, at: Date): Promise<bigint> {
    for (let tries = 0; tries < MOST_TRIES; tries += 1) {
      const last = await this.lastNumber(conversationId);
      const result =
        last === undefined
          ? await this.client.execute(
              `INSERT INTO conversations (conversation_id, last_number, last_at)
               VALUES (?, 1, ?) IF NOT EXISTS`,
              [conversationId, at],
            )
          : await this.client.execute(
              `UPDATE conversations SET last_number = ?, last_at = ?
               WHERE conversation_id = ? IF last_number = ?`,
              [long(last + 1n), at, conversationId, long(last)],
            );
      if (result.wasApplied()) return (last ?? 0n) + 1n;
    }
    throw new RpcException({ code: status.UNAVAILABLE, message: 'The conversation is too busy' });
  }

  /**
   * The number is the line's from now on: a later try of it finds it here. If a try that came
   * after a slow one kept its number first, that one is the line's: it is returned, and this
   * number is left without a line.
   */
  async keepNumber(
    conversationId: string,
    clientId: string,
    line: StoredLine,
  ): Promise<StoredLine> {
    const kept = await this.client.execute(
      `UPDATE client_ids USING TTL ${KEEP_SECONDS} SET author_id = ?, text = ?, number = ?, sent_at = ?
       WHERE conversation_id = ? AND client_id = ? IF number = null`,
      [
        person(line.authorId),
        line.text,
        long(line.number),
        line.sentAt,
        conversationId,
        uuid(clientId),
      ],
    );
    if (kept.wasApplied()) return line;
    const row = kept.first();
    return {
      ...line,
      number: bigintOf(row.get('number') as types.Long),
      sentAt: (row.get('sent_at') as Date | null) ?? line.sentAt,
    };
  }

  /** Writing the same line twice leaves it as it was. */
  async write(conversationId: string, line: StoredLine): Promise<void> {
    await this.client.execute(
      `INSERT INTO lines (conversation_id, block, number, author_id, text, sent_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        conversationId,
        blockOf(line.number),
        long(line.number),
        person(line.authorId),
        line.text,
        line.sentAt,
      ],
    );
  }

  /**
   * The conversation of these two goes, with all it left behind: lines, reads, page ids and
   * each one's note of the other. The conversation row goes last, so a fall before it leaves
   * the rest to be found again. With the number of a line written late, when an earlier erasing
   * already took the conversation row, its block goes too.
   */
  async erase(userId: string, otherId: string, late = 0n): Promise<void> {
    const conversationId = conversationOf(userId, otherId);
    const known = (await this.lastNumber(conversationId)) ?? 0n;
    const last = known > late ? known : late;
    for (let block = 0; block <= blockOf(last); block += 1) {
      await this.client.execute('DELETE FROM lines WHERE conversation_id = ? AND block = ?', [
        conversationId,
        block,
      ]);
    }
    await Promise.all([
      this.client.execute('DELETE FROM reads WHERE conversation_id = ?', [conversationId]),
      this.client.execute('DELETE FROM client_ids WHERE conversation_id = ?', [conversationId]),
      this.client.execute('DELETE FROM talks WHERE user_id = ? AND with_id = ?', [
        person(otherId),
        person(userId),
      ]),
      this.client.execute('DELETE FROM talks WHERE user_id = ? AND with_id = ?', [
        person(userId),
        person(otherId),
      ]),
    ]);
    await this.client.execute('DELETE FROM conversations WHERE conversation_id = ?', [
      conversationId,
    ]);
  }

  async lastNumber(conversationId: string): Promise<bigint | undefined> {
    const { rows } = await this.client.execute(
      'SELECT last_number FROM conversations WHERE conversation_id = ?',
      [conversationId],
    );
    const last = rows[0]?.get('last_number') as types.Long | null | undefined;
    return last ? bigintOf(last) : undefined;
  }

  /** Up to "most" lines before a number, newest first, going back block by block. */
  async before(conversationId: string, before: bigint, most: number): Promise<StoredLine[]> {
    const found: StoredLine[] = [];
    for (let block = blockOf(before - 1n); block >= 0 && found.length < most; block -= 1) {
      const { rows } = await this.client.execute(
        `SELECT * FROM lines WHERE conversation_id = ? AND block = ? AND number < ? LIMIT ?`,
        [conversationId, block, long(before), most - found.length],
      );
      found.push(...rows.map(lineOf));
    }
    return found;
  }

  /** Up to "most" lines after a number and up to the last, oldest first. */
  async after(
    conversationId: string,
    after: bigint,
    last: bigint,
    most: number,
  ): Promise<StoredLine[]> {
    const found: StoredLine[] = [];
    for (
      let block = blockOf(after + 1n);
      block <= blockOf(last) && found.length < most;
      block += 1
    ) {
      const { rows } = await this.client.execute(
        `SELECT * FROM lines WHERE conversation_id = ? AND block = ? AND number > ?
         ORDER BY number ASC LIMIT ?`,
        [conversationId, block, long(after), most - found.length],
      );
      found.push(...rows.map(lineOf));
    }
    return found;
  }

  /** Only forward: a page that is behind never takes it back. True when it moved. */
  async markRead(conversationId: string, userId: string, upTo: bigint): Promise<boolean> {
    const first = await this.client.execute(
      'INSERT INTO reads (conversation_id, user_id, read_until) VALUES (?, ?, ?) IF NOT EXISTS',
      [conversationId, person(userId), long(upTo)],
    );
    if (first.wasApplied()) return true;
    const moved = await this.client.execute(
      'UPDATE reads SET read_until = ? WHERE conversation_id = ? AND user_id = ? IF read_until < ?',
      [long(upTo), conversationId, person(userId), long(upTo)],
    );
    return moved.wasApplied();
  }

  /** Each keeps the other among those they talked with. */
  async addTalk(a: string, b: string): Promise<void> {
    await Promise.all([
      this.client.execute('INSERT INTO talks (user_id, with_id) VALUES (?, ?)', [
        person(a),
        person(b),
      ]),
      this.client.execute('INSERT INTO talks (user_id, with_id) VALUES (?, ?)', [
        person(b),
        person(a),
      ]),
    ]);
  }

  /** Everyone the person talked with, page by page however many they are. */
  async talksOf(userId: string): Promise<string[]> {
    const others: string[] = [];
    let pageState: string | undefined;
    do {
      const page = await this.client.execute(
        'SELECT with_id FROM talks WHERE user_id = ?',
        [person(userId)],
        { fetchSize: 5_000, ...(pageState ? { pageState } : {}) },
      );
      for (const row of page.rows) others.push(String(row.get('with_id')));
      pageState = page.pageState ?? undefined;
    } while (pageState);
    return others;
  }

  /** The last number and moment of each of these conversations that has lines. */
  async lastOf(conversationIds: string[]): Promise<Map<string, { number: bigint; at: Date }>> {
    const found = new Map<string, { number: bigint; at: Date }>();
    for (let from = 0; from < conversationIds.length; from += AT_ONCE) {
      const { rows } = await this.client.execute(
        'SELECT conversation_id, last_number, last_at FROM conversations WHERE conversation_id IN ?',
        [conversationIds.slice(from, from + AT_ONCE)],
      );
      for (const row of rows) {
        found.set(row.get('conversation_id'), {
          number: bigintOf(row.get('last_number')),
          at: row.get('last_at') ?? new Date(0),
        });
      }
    }
    return found;
  }

  /** How far the person has seen each of these conversations. */
  async readsOf(conversationIds: string[], userId: string): Promise<Map<string, bigint>> {
    const found = new Map<string, bigint>();
    for (let from = 0; from < conversationIds.length; from += AT_ONCE) {
      const { rows } = await this.client.execute(
        'SELECT conversation_id, read_until FROM reads WHERE conversation_id IN ? AND user_id = ?',
        [conversationIds.slice(from, from + AT_ONCE), person(userId)],
      );
      for (const row of rows)
        found.set(row.get('conversation_id'), bigintOf(row.get('read_until')));
    }
    return found;
  }

  async isErased(...userIds: string[]): Promise<boolean> {
    const { rowLength } = await this.client.execute(
      'SELECT user_id FROM erased_users WHERE user_id IN ?',
      [userIds.map(person)],
    );
    return rowLength > 0;
  }
}

function lineOf(row: types.Row): StoredLine {
  return {
    number: bigintOf(row.get('number')),
    authorId: String(row.get('author_id')),
    text: row.get('text') ?? '',
    sentAt: row.get('sent_at') ?? new Date(0),
  };
}
