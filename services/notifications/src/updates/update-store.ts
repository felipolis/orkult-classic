import { Injectable } from '@nestjs/common';
import { Cassandra } from '@orkult/service-kit';
import { types } from 'cassandra-driver';
import { readWhat, type What, writeWhat } from './update.js';

/** Copies written at once: a thousand friends do not wait for each other one by one. */
const AT_ONCE = 100;

export type StoredUpdate = {
  updateId: string;
  actorId: string;
  content: string;
  what: What;
};

/**
 * An update to deliver. A version, when given, is the write time of its copies: of two writes
 * of the same update, the one of the greater version stays, whichever lands last.
 */
export type NewUpdate = StoredUpdate & { version?: number };

/**
 * Rows read from a box: the updates this version can show, and the last row read with how many
 * were read, so that paging goes on past the rows it could not show.
 */
export type Slice = { updates: StoredUpdate[]; last?: string; count: number };

const person = (id: string) => types.Long.fromString(id);
const uuid = (id: string) => types.Uuid.fromString(id);

/** The boxes of updates in Cassandra: one partition per person, and one of each person's own. */
@Injectable()
export class UpdateStore {
  constructor(private readonly cassandra: Cassandra) {}

  private get client() {
    return this.cassandra.client;
  }

  /**
   * One copy for each friend, and one in the actor's own list. Writing it again writes the
   * same rows, so an event read twice changes nothing; a batch of photos rewrites its count.
   */
  async deliver(update: NewUpdate, recipientIds: string[]): Promise<void> {
    const what = writeWhat(update.what);
    const stamp = update.version === undefined ? '' : ' USING TIMESTAMP ?';
    const version = update.version === undefined ? [] : [types.Long.fromNumber(update.version)];
    await this.client.execute(
      `INSERT INTO updates_by_actor (actor_id, update_id, content, what) VALUES (?, ?, ?, ?)${stamp}`,
      [person(update.actorId), uuid(update.updateId), update.content, what, ...version],
      { prepare: true },
    );
    for (let from = 0; from < recipientIds.length; from += AT_ONCE) {
      await Promise.all(
        recipientIds.slice(from, from + AT_ONCE).map((recipientId) =>
          this.client.execute(
            `INSERT INTO updates_by_user (user_id, update_id, actor_id, content, what)
             VALUES (?, ?, ?, ?, ?)${stamp}`,
            [
              person(recipientId),
              uuid(update.updateId),
              person(update.actorId),
              update.content,
              what,
              ...version,
            ],
            { prepare: true },
          ),
        ),
      );
    }
  }

  /** Takes back the copies of an update from these boxes. */
  async takeBack(updateId: string, userIds: string[]): Promise<void> {
    if (userIds.length === 0) return;
    await this.client.execute(
      'DELETE FROM updates_by_user WHERE user_id IN ? AND update_id = ?',
      [userIds.map(person), uuid(updateId)],
      { prepare: true },
    );
  }

  /** A slice of someone's box, newest first, older than an update and newer than a moment. */
  async boxOf(
    userId: string,
    { before, since, limit }: { before?: string; since?: string; limit: number },
  ): Promise<Slice> {
    const { rows } = await this.client.execute(
      `SELECT update_id, actor_id, content, what FROM updates_by_user
       WHERE user_id = ? AND update_id < ? AND update_id > ? LIMIT ?`,
      [person(userId), uuid(before ?? MAX_UUID), uuid(since ?? MIN_UUID), limit],
      { prepare: true },
    );
    return sliceOf(rows, (row) => row.get('actor_id').toString());
  }

  async ownOf(actorId: string, before: string | undefined, limit: number): Promise<Slice> {
    const { rows } = await this.client.execute(
      `SELECT update_id, content, what FROM updates_by_actor
       WHERE actor_id = ? AND update_id < ? LIMIT ?`,
      [person(actorId), uuid(before ?? MAX_UUID), limit],
      { prepare: true },
    );
    return sliceOf(rows, () => actorId);
  }

  /** All of someone's own updates of one kind, of the last 30 days. */
  async allOwnOf<Kind extends What['$case']>(
    actorId: string,
    kind: Kind,
  ): Promise<(StoredUpdate & { what: Extract<What, { $case: Kind }> })[]> {
    const result = await this.client.execute(
      'SELECT update_id, content, what FROM updates_by_actor WHERE actor_id = ?',
      [person(actorId)],
      { prepare: true, fetchSize: 500 },
    );
    const found: (StoredUpdate & { what: Extract<What, { $case: Kind }> })[] = [];
    for await (const row of result) {
      const what = readWhat(row.get('what'));
      if (what?.$case === kind) {
        found.push({
          updateId: row.get('update_id').toString(),
          actorId,
          content: row.get('content'),
          what: what as Extract<What, { $case: Kind }>,
        });
      }
    }
    return found;
  }

  /** Hidden by its actor: friends lose it when they read, and it leaves the actor's list now. */
  async forgetOwn(actorId: string, updateId: string): Promise<void> {
    await this.client.execute(
      'DELETE FROM updates_by_actor WHERE actor_id = ? AND update_id = ?',
      [person(actorId), uuid(updateId)],
      { prepare: true },
    );
  }

  /** Whether this update is the actor's own. */
  async isOwn(actorId: string, updateId: string): Promise<boolean> {
    const { rowLength } = await this.client.execute(
      'SELECT update_id FROM updates_by_actor WHERE actor_id = ? AND update_id = ?',
      [person(actorId), uuid(updateId)],
      { prepare: true },
    );
    return rowLength === 1;
  }

  /** The person left: their box and their own list go. Copies they made are left out on reading. */
  async erase(userId: string): Promise<void> {
    await Promise.all([
      this.client.execute('DELETE FROM updates_by_user WHERE user_id = ?', [person(userId)], {
        prepare: true,
      }),
      this.client.execute('DELETE FROM updates_by_actor WHERE actor_id = ?', [person(userId)], {
        prepare: true,
      }),
    ]);
  }
}

function sliceOf(rows: types.Row[], actorOf: (row: types.Row) => string): Slice {
  const updates = rows.flatMap((row) => {
    const what = readWhat(row.get('what'));
    return what
      ? [
          {
            updateId: row.get('update_id').toString(),
            actorId: actorOf(row),
            content: row.get('content'),
            what,
          },
        ]
      : [];
  });
  return { updates, last: rows.at(-1)?.get('update_id').toString(), count: rows.length };
}

/** Cassandra compares these uuids by their bytes: nothing sorts before the first, nor after the last. */
const MIN_UUID = '00000000-0000-7000-8000-000000000000';
const MAX_UUID = 'ffffffff-ffff-7fff-bfff-ffffffffffff';

/** The smallest version 7 uuid of a moment: the updates newer than it sort after it. */
export function uuidOfMoment(at: Date): string {
  const time = at.getTime().toString(16).padStart(12, '0');
  return `${time.slice(0, 8)}-${time.slice(8, 12)}-7000-8000-000000000000`;
}
