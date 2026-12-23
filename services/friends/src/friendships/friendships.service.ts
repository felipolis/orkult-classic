import { Injectable } from '@nestjs/common';
import type {
  FriendsBoxResponse,
  ListFriendsResponse,
  MutualFriendsResponse,
} from '@orkult/contracts/friends';
import { FRIENDS_BOX_SIZE, FRIENDS_PER_PAGE } from '@orkult/contracts/people-rules';
import { inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { announceFriends, pairKey } from '../events/announce.js';
import { lockPeopleStillHere } from '../people/people.js';
import { RelationCache } from '../relation/relation-cache.js';

/** People without a name yet, whose profile is still on its way, go to the end. */
const ALPHABETICAL = 'people.sort_name NULLS LAST, friendships.friend_id';

@Injectable()
export class FriendshipsService {
  constructor(
    private readonly pool: Pool,
    private readonly cache: RelationCache,
  ) {}

  /** Both rows go together, and with them the places in each other's groups. */
  async remove(userId: string, friendId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeopleStillHere(transaction, userId, friendId);
      const { rowCount } = await transaction.query(
        `DELETE FROM friendships
         WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)`,
        [userId, friendId],
      );
      if (rowCount) {
        await announceFriends(transaction, pairKey(userId, friendId), {
          $case: 'removed',
          value: { userId, friendId },
        });
      }
    });
    await this.cache.changed(userId, friendId);
  }

  /** The owner's friends among these people and in these groups of the owner's. */
  async among(ownerId: string, userIds: string[], groupIds: string[]): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT friend_id::text AS id FROM friendships
       WHERE user_id = $1 AND friend_id = ANY($2::bigint[])
       UNION
       SELECT friend_id::text FROM group_members
       WHERE owner_id = $1 AND group_id = ANY($3::bigint[])`,
      [ownerId, userIds, groupIds],
    );
    return rows.map(({ id }) => id);
  }

  /** Never more than MAX_FRIENDS: a friendship is refused past it. */
  async all(userId: string): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      'SELECT friend_id::text AS id FROM friendships WHERE user_id = $1',
      [userId],
    );
    return rows.map(({ id }) => id);
  }

  /** Who among these people is a friend of this one, with neither ignoring the other. */
  async closeFriends(userId: string, among: string[]): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT f.friend_id::text AS id FROM friendships f
       WHERE f.user_id = $1 AND f.friend_id = ANY($2::bigint[])
         AND NOT EXISTS (
           SELECT 1 FROM ignores i
           WHERE (i.user_id = $1 AND i.ignored_id = f.friend_id)
              OR (i.user_id = f.friend_id AND i.ignored_id = $1)
         )`,
      [userId, among],
    );
    return rows.map(({ id }) => id);
  }

  /**
   * Every friend, with what the chat list ranks them by: being among the best friends, and the
   * friends the two have in common.
   */
  async chatCandidates(
    userId: string,
  ): Promise<{ friendId: string; bestFriend: boolean; friendsInCommon: number }[]> {
    const { rows } = await this.pool.query<{ id: string; best: boolean; common: number }>(
      `SELECT f.friend_id::text AS id,
         EXISTS (
           SELECT 1 FROM group_members m JOIN groups g ON g.id = m.group_id
           WHERE m.owner_id = $1 AND m.friend_id = f.friend_id AND g.starter = 'best_friends'
         ) AS best,
         (SELECT count(*)::int FROM friendships mine
          JOIN friendships theirs ON theirs.user_id = f.friend_id AND theirs.friend_id = mine.friend_id
          WHERE mine.user_id = $1) AS common
       FROM friendships f WHERE f.user_id = $1`,
      [userId],
    );
    return rows.map(({ id, best, common }) => ({
      friendId: id,
      bestFriend: best,
      friendsInCommon: common,
    }));
  }

  async list(
    ownerId: string,
    viewerId: string,
    page: number,
    groupId: string | undefined,
  ): Promise<ListFriendsResponse> {
    const inGroup = groupId
      ? `AND EXISTS (SELECT FROM group_members
                     WHERE group_id = $2 AND owner_id = friendships.user_id
                       AND friend_id = friendships.friend_id)`
      : 'AND $2::bigint IS NULL';
    const [pageRows, totalRows, mutualRows] = await Promise.all([
      this.pool.query<{ id: string }>(
        `SELECT friend_id::text AS id FROM friendships
         LEFT JOIN people ON people.user_id = friend_id
         WHERE friendships.user_id = $1 ${inGroup}
         ORDER BY ${ALPHABETICAL}
         LIMIT $3 OFFSET $4`,
        [ownerId, groupId ?? null, FRIENDS_PER_PAGE, (page - 1) * FRIENDS_PER_PAGE],
      ),
      this.pool.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM friendships
         WHERE friendships.user_id = $1 ${inGroup}`,
        [ownerId, groupId ?? null],
      ),
      viewerId === ownerId
        ? { rows: [] }
        : this.pool.query<{ id: string }>(
            `SELECT friendships.friend_id::text AS id FROM friendships
             JOIN friendships mine ON mine.user_id = $2 AND mine.friend_id = friendships.friend_id
             LEFT JOIN people ON people.user_id = friendships.friend_id
             WHERE friendships.user_id = $1
             ORDER BY ${ALPHABETICAL}`,
            [ownerId, viewerId],
          ),
    ]);
    return {
      userIds: pageRows.rows.map(({ id }) => id),
      total: totalRows.rows[0]?.total ?? 0,
      mutualIds: mutualRows.rows.map(({ id }) => id),
    };
  }

  /** The friends two people have in common, the viewer's newest first: the box on a profile. */
  async mutual(viewerId: string, ownerId: string): Promise<MutualFriendsResponse> {
    const { rows } = await this.pool.query<{ id: string; total: number }>(
      `SELECT mine.friend_id::text AS id, count(*) OVER ()::int AS total FROM friendships mine
       JOIN friendships theirs ON theirs.user_id = $2 AND theirs.friend_id = mine.friend_id
       WHERE mine.user_id = $1
       ORDER BY mine.since DESC, mine.friend_id LIMIT $3`,
      [viewerId, ownerId, FRIENDS_BOX_SIZE],
    );
    return { userIds: rows.map(({ id }) => id), total: rows[0]?.total ?? 0 };
  }

  /** The newest friends first. */
  async box(ownerId: string): Promise<FriendsBoxResponse> {
    const [newest, total] = await Promise.all([
      this.pool.query<{ id: string }>(
        `SELECT friend_id::text AS id FROM friendships
         WHERE user_id = $1 ORDER BY since DESC, friend_id LIMIT $2`,
        [ownerId, FRIENDS_BOX_SIZE],
      ),
      this.pool.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM friendships WHERE user_id = $1',
        [ownerId],
      ),
    ]);
    return { userIds: newest.rows.map(({ id }) => id), total: total.rows[0]?.total ?? 0 };
  }
}
