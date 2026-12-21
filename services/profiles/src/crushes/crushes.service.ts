import { Injectable } from '@nestjs/common';
import { MAX_TEASER_LENGTH, TEASER_EVERY_HOURS } from '@orkult/contracts/people-rules';
import { fieldsOf } from '@orkult/contracts/profile-fields';
import { CrushDenial, CrushList, TeaserDenial } from '@orkult/contracts/profiles';
import { CrushEvent } from '@orkult/contracts/profiles-events';
import { announce, inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { FriendsClient } from '../viewing/friends.client.js';

type ListName = 'crushes' | 'hot';

const LIST_NAMES: Partial<Record<CrushList, ListName>> = {
  [CrushList.CRUSH_LIST_CRUSHES]: 'crushes',
  [CrushList.CRUSH_LIST_HOT]: 'hot',
};

/** Filling in any of these opens the menu, as the Help of February 2008 says. */
const PERSONAL = fieldsOf('personal').map(({ name }) => name);

/**
 * "paqueras", "gatos e gatas" and teasers. The lists are private: nobody learns they are on one,
 * except two people on each other's paqueras, who are both told the first time it happens.
 */
@Injectable()
export class CrushesService {
  constructor(
    private readonly pool: Pool,
    private readonly friends: FriendsClient,
  ) {}

  async setOnList(
    ownerId: string,
    personId: string,
    list: CrushList,
    on: boolean,
  ): Promise<CrushDenial | undefined> {
    const name = LIST_NAMES[list];
    if (!name || ownerId === personId) return CrushDenial.CRUSH_DENIAL_NOT_OPEN;
    if (!on) {
      await this.pool.query(
        'DELETE FROM crush_lists WHERE owner_id = $1 AND list = $2 AND person_id = $3',
        [ownerId, name, personId],
      );
      return undefined;
    }
    // Asked before, since a match is not told between people who ignore each other.
    const ignores = name === 'crushes' && (await this.friends.eitherIgnores(ownerId, personId));
    return inTransaction(this.pool, async (transaction) => {
      // Both stay locked: an erasing waits, and two people adding each other at the same time
      // take turns, so the second always sees the first and the match is told once.
      await lockPeople(transaction, ownerId, personId);
      if (!(await bothHere(transaction, ownerId, personId))) {
        return CrushDenial.CRUSH_DENIAL_NOT_OPEN;
      }
      if (!(await isOpen(transaction, personId))) return CrushDenial.CRUSH_DENIAL_NOT_OPEN;
      await transaction.query(
        `INSERT INTO crush_lists (owner_id, list, person_id) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [ownerId, name, personId],
      );
      if (ignores && !ignores.aIgnoresB && !ignores.bIgnoresA) {
        await tellMatch(transaction, ownerId, personId);
      }
      return undefined;
    });
  }

  async lists(ownerId: string): Promise<{ crushIds: string[]; hotIds: string[] }> {
    const { rows } = await this.pool.query<{ list: ListName; personId: string }>(
      `SELECT list, person_id::text AS "personId" FROM crush_lists
       WHERE owner_id = $1 ORDER BY added_at DESC, person_id`,
      [ownerId],
    );
    const of = (list: ListName) =>
      rows.filter((row) => row.list === list).map(({ personId }) => personId);
    return { crushIds: of('crushes'), hotIds: of('hot') };
  }

  async menu(
    viewerId: string,
    ownerId: string,
  ): Promise<{ open: boolean; onCrushes: boolean; onHot: boolean }> {
    if (viewerId === ownerId) return { open: false, onCrushes: false, onHot: false };
    const [open, { rows }] = await Promise.all([
      isOpen(this.pool, ownerId),
      this.pool.query<{ list: ListName }>(
        'SELECT list FROM crush_lists WHERE owner_id = $1 AND person_id = $2',
        [viewerId, ownerId],
      ),
    ]);
    const on = new Set(rows.map(({ list }) => list));
    return { open, onCrushes: on.has('crushes'), onHot: on.has('hot') };
  }

  /**
   * Someone the recipient ignores is told the teaser went, and nothing is sent: the sender
   * must not find out.
   */
  async tease(fromId: string, toId: string, typed: string): Promise<TeaserDenial | undefined> {
    const text = typed.trim().replace(/\s+/g, ' ');
    if (!text) return TeaserDenial.TEASER_DENIAL_EMPTY;
    if (text.length > MAX_TEASER_LENGTH) return TeaserDenial.TEASER_DENIAL_TOO_LONG;
    if (fromId === toId) return TeaserDenial.TEASER_DENIAL_NOT_OPEN;
    const { bIgnoresA: ignored } = await this.friends.eitherIgnores(fromId, toId);
    return inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, fromId, toId);
      if (!(await bothHere(transaction, fromId, toId)) || !(await isOpen(transaction, toId))) {
        return TeaserDenial.TEASER_DENIAL_NOT_OPEN;
      }
      const { rowCount } = await transaction.query(
        `INSERT INTO teasers (from_id, to_id) VALUES ($1, $2)
         ON CONFLICT (from_id, to_id) DO UPDATE SET sent_at = now()
         WHERE teasers.sent_at <= now() - make_interval(hours => $3)`,
        [fromId, toId, TEASER_EVERY_HOURS],
      );
      if (!rowCount) return TeaserDenial.TEASER_DENIAL_TOO_SOON;
      if (!ignored) {
        await announce(transaction, {
          topic: 'profiles.crushes',
          key: toId,
          payload: CrushEvent.encode({
            event: { $case: 'teaserSent', value: { fromId, toId, text } },
          }).finish(),
        });
      }
      return undefined;
    });
  }
}

/** Everything about this person on either side, as their profile is erased. */
export async function eraseCrushes(transaction: PoolClient, userId: string): Promise<void> {
  await transaction.query('DELETE FROM crush_lists WHERE owner_id = $1 OR person_id = $1', [
    userId,
  ]);
  await transaction.query('DELETE FROM crush_matches WHERE low_id = $1 OR high_id = $1', [userId]);
  await transaction.query('DELETE FROM teasers WHERE from_id = $1 OR to_id = $1', [userId]);
}

async function bothHere(transaction: PoolClient, a: string, b: string): Promise<boolean> {
  const { rows } = await transaction.query<{ count: number }>(
    'SELECT count(*)::int AS count FROM general WHERE user_id IN ($1, $2) AND NOT removed',
    [a, b],
  );
  return rows[0]?.count === 2;
}

async function isOpen(client: Pool | PoolClient, userId: string): Promise<boolean> {
  const { rowCount } = await client.query(
    'SELECT FROM fields WHERE user_id = $1 AND name = ANY($2) LIMIT 1',
    [userId, PERSONAL],
  );
  return rowCount === 1;
}

/** When the other already has this person on their paqueras, and the two were never told. */
async function tellMatch(transaction: PoolClient, ownerId: string, personId: string) {
  const { rowCount: mutual } = await transaction.query(
    `SELECT FROM crush_lists WHERE owner_id = $1 AND list = 'crushes' AND person_id = $2`,
    [personId, ownerId],
  );
  if (!mutual) return;
  const [low, high] =
    BigInt(ownerId) < BigInt(personId) ? [ownerId, personId] : [personId, ownerId];
  const { rowCount: first } = await transaction.query(
    'INSERT INTO crush_matches (low_id, high_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [low, high],
  );
  if (!first) return;
  for (const [userId, matchId] of [
    [ownerId, personId],
    [personId, ownerId],
  ] as const) {
    await announce(transaction, {
      topic: 'profiles.crushes',
      key: userId,
      payload: CrushEvent.encode({
        event: { $case: 'matched', value: { userId, matchId } },
      }).finish(),
    });
  }
}
