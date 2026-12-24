import { Injectable } from '@nestjs/common';
import { CHAT_LIST_SIZE } from '@orkult/contracts/chat-rules';
import type { ChatCandidate } from '@orkult/contracts/friends';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { FriendsClient } from '../clients/friends.client.js';

/** A list is ranked again once it is this old, the first time it is needed. */
const RANK_EVERY_MS = 24 * 60 * 60 * 1_000;
/** The scraps that count: those of the last 30 days. */
export const SCRAPS_DAYS = 30;

/**
 * What puts a friend high on the list, as the blog of 20/11/2008 says: being among the best
 * friends, the scraps written to them lately and the friends in common. The weights are ours.
 */
const BEST_FRIEND = 100;
const PER_SCRAP = 5;
const MOST_SCRAPS = 10;

/**
 * The chat list of each person: the friends it ranks best, plus those they put on it by hand,
 * less those they took off it.
 */
@Injectable()
export class ChatListService {
  constructor(
    private readonly pool: Pool,
    private readonly friends: FriendsClient,
  ) {}

  /**
   * Ranks the list again when it is a day old, or was never ranked. The friends that come back
   * when it ranks, or undefined.
   */
  async keepFresh(ownerId: string): Promise<ChatCandidate[] | undefined> {
    if (await this.isFresh(this.pool, ownerId)) return undefined;
    return inTransaction(this.pool, async (transaction) => {
      // Two pages that ask at once rank it once. The friends are asked under the lock, so a
      // friendship made or undone meanwhile waits for it and is never undone by old answers.
      await lockPeople(transaction, ownerId);
      if (await this.isFresh(transaction, ownerId)) return undefined;
      const candidates = await this.friends.candidates(ownerId);
      await this.rank(transaction, ownerId, candidates);
      return candidates;
    });
  }

  /** The list, best first; and the other friends, as the ranking places them. */
  async friendsOf(ownerId: string): Promise<{ onList: string[]; offList: string[] }> {
    const candidates = (await this.keepFresh(ownerId)) ?? (await this.friends.candidates(ownerId));
    const onList = await this.members(ownerId);
    const listed = new Set(onList);
    const scores = await this.scores(this.pool, ownerId, candidates);
    const offList = candidates
      .map(({ friendId }) => friendId)
      .filter((id) => !listed.has(id))
      .sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0) || compareIds(a, b));
    return { onList: onList.filter((id) => scores.has(id)), offList };
  }

  /** Best first. */
  async members(ownerId: string): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT friend_id::text AS id FROM lists WHERE owner_id = $1 ORDER BY rank, friend_id',
      [ownerId],
    );
    return rows.map(({ id }) => id);
  }

  /** Who among these people has the viewer on their list. */
  async listing(viewerId: string, among: string[]): Promise<Set<string>> {
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT owner_id::text AS id FROM lists WHERE friend_id = $1 AND owner_id = ANY($2::bigint[])',
      [viewerId, among],
    );
    return new Set(rows.map(({ id }) => id));
  }

  /** Put on the list or taken off it by hand. Only a friend: false otherwise. */
  async change(ownerId: string, friendId: string, onList: boolean): Promise<boolean> {
    if (!(await this.friends.partners(ownerId, [friendId])).has(friendId)) return false;
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, ownerId);
      await transaction.query(
        `INSERT INTO list_choices (owner_id, friend_id, on_list) VALUES ($1, $2, $3)
         ON CONFLICT (owner_id, friend_id) DO UPDATE SET on_list = EXCLUDED.on_list`,
        [ownerId, friendId, onList],
      );
      if (!onList) {
        await transaction.query('DELETE FROM lists WHERE owner_id = $1 AND friend_id = $2', [
          ownerId,
          friendId,
        ]);
        return;
      }
      await transaction.query(
        `INSERT INTO lists (owner_id, friend_id, rank)
         SELECT $1, $2, coalesce(max(rank), 0) + 1 FROM lists WHERE owner_id = $1
         ON CONFLICT (owner_id, friend_id) DO NOTHING`,
        [ownerId, friendId],
      );
    });
    return true;
  }

  /**
   * A new friendship: each goes on the other's list at once, if it has room and the friend was
   * not taken off it by hand. A list never ranked yet gets them when it is.
   */
  async befriended(a: string, b: string): Promise<void> {
    for (const [ownerId, friendId] of [
      [a, b],
      [b, a],
    ] as const) {
      await inTransaction(this.pool, async (transaction) => {
        await lockPeople(transaction, ownerId);
        await transaction.query(
          `INSERT INTO lists (owner_id, friend_id, rank)
           SELECT $1, $2, coalesce((SELECT max(rank) FROM lists WHERE owner_id = $1), 0) + 1
           WHERE EXISTS (SELECT 1 FROM lists_ranked WHERE owner_id = $1)
             AND (SELECT count(*) FROM lists WHERE owner_id = $1) < $3
             AND NOT EXISTS (
               SELECT 1 FROM list_choices WHERE owner_id = $1 AND friend_id = $2 AND NOT on_list
             )
           ON CONFLICT (owner_id, friend_id) DO NOTHING`,
          [ownerId, friendId, CHAT_LIST_SIZE],
        );
      });
    }
  }

  /** No longer friends: off each other's lists, and the choices about them forgotten. */
  async unfriended(a: string, b: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, a, b);
      await transaction.query(
        `DELETE FROM lists
         WHERE (owner_id = $1 AND friend_id = $2) OR (owner_id = $2 AND friend_id = $1)`,
        [a, b],
      );
      await transaction.query(
        `DELETE FROM list_choices
         WHERE (owner_id = $1 AND friend_id = $2) OR (owner_id = $2 AND friend_id = $1)`,
        [a, b],
      );
    });
  }

  private async isFresh(client: Pool | PoolClient, ownerId: string): Promise<boolean> {
    const { rows } = await client.query<{ ranked_at: Date }>(
      'SELECT ranked_at FROM lists_ranked WHERE owner_id = $1',
      [ownerId],
    );
    const rankedAt = rows[0]?.ranked_at;
    return !!rankedAt && Date.now() - rankedAt.getTime() < RANK_EVERY_MS;
  }

  private async rank(
    transaction: PoolClient,
    ownerId: string,
    candidates: ChatCandidate[],
  ): Promise<void> {
    const scores = await this.scores(transaction, ownerId, candidates);
    const { rows: choices } = await transaction.query<{ id: string; on_list: boolean }>(
      'SELECT friend_id::text AS id, on_list FROM list_choices WHERE owner_id = $1',
      [ownerId],
    );
    const chosen = new Map(choices.map(({ id, on_list }) => [id, on_list]));
    const ranked = [...scores.keys()]
      .filter((id) => chosen.get(id) !== false)
      .sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0) || compareIds(a, b));
    const shown = [
      ...ranked.slice(0, CHAT_LIST_SIZE),
      ...ranked.slice(CHAT_LIST_SIZE).filter((id) => chosen.get(id) === true),
    ];
    await transaction.query('DELETE FROM lists WHERE owner_id = $1', [ownerId]);
    await transaction.query(
      `INSERT INTO lists (owner_id, friend_id, rank)
       SELECT $1, friend_id, rank FROM unnest($2::bigint[]) WITH ORDINALITY AS l(friend_id, rank)`,
      [ownerId, shown],
    );
    // Choices about someone who is no longer a friend are forgotten.
    await transaction.query(
      'DELETE FROM list_choices WHERE owner_id = $1 AND NOT (friend_id = ANY($2::bigint[]))',
      [ownerId, [...scores.keys()]],
    );
    await transaction.query(
      `INSERT INTO lists_ranked (owner_id, ranked_at) VALUES ($1, now())
       ON CONFLICT (owner_id) DO UPDATE SET ranked_at = EXCLUDED.ranked_at`,
      [ownerId],
    );
  }

  /** Each friend's score: every friend has one, even 0. */
  private async scores(
    client: Pool | PoolClient,
    ownerId: string,
    candidates: ChatCandidate[],
  ): Promise<Map<string, number>> {
    const { rows } = await client.query<{ id: string; scraps: number }>(
      `SELECT owner_id::text AS id, count(*)::int AS scraps FROM recent_scraps
       WHERE author_id = $1 AND sent_at > now() - make_interval(days => $2)
       GROUP BY owner_id`,
      [ownerId, SCRAPS_DAYS],
    );
    const scraps = new Map(rows.map(({ id, scraps }) => [id, scraps]));
    return new Map(
      candidates.map(({ friendId, bestFriend, friendsInCommon }) => [
        friendId,
        (bestFriend ? BEST_FRIEND : 0) +
          Math.min(scraps.get(friendId) ?? 0, MOST_SCRAPS) * PER_SCRAP +
          friendsInCommon,
      ]),
    );
  }
}

function compareIds(a: string, b: string): number {
  return BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0;
}
