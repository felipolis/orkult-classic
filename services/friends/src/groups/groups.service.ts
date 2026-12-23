import { Injectable } from '@nestjs/common';
import { type Group, GroupDenial, StarterGroup } from '@orkult/contracts/friends';
import { MAX_GROUPS } from '@orkult/contracts/people-rules';
import { inTransaction, refuse } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { lockPeopleStillHere } from '../people/people.js';

/** Groups are private: nobody is told they were put in one. */
@Injectable()
export class GroupsService {
  constructor(private readonly pool: Pool) {}

  /** The ones every account starts with first, in their order, then the others by name. */
  async list(ownerId: string, friendId: string | undefined): Promise<Group[]> {
    const { rows } = await this.pool.query<Omit<Group, 'starter'> & { starter: Starter | null }>(
      `SELECT groups.id::text AS "groupId", coalesce(groups.name, '') AS name, groups.starter,
              count(group_members.friend_id)::int AS members,
              coalesce(bool_or(group_members.friend_id = $2), false) AS "hasFriend"
       FROM groups LEFT JOIN group_members ON group_members.group_id = groups.id
       WHERE groups.owner_id = $1
       GROUP BY groups.id
       ORDER BY array_position($3::text[], groups.starter), lower(groups.name)`,
      [ownerId, friendId ?? null, STARTERS],
    );
    return rows.map((row) => ({
      ...row,
      starter: row.starter ? STARTER_GROUPS[row.starter] : StarterGroup.STARTER_GROUP_UNSPECIFIED,
    }));
  }

  /**
   * At most 30, counted with the owner's row locked, so two at once cannot make 31. The starter
   * groups come first, even when the news of the new profile is late, so they count too.
   */
  async create(ownerId: string, name: string): Promise<Group | GroupDenial> {
    return inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, ownerId))) refuse('the owner left Orkult');
      await this.makeStarterGroups(transaction, ownerId);
      const { rows } = await transaction.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM groups WHERE owner_id = $1',
        [ownerId],
      );
      if ((rows[0]?.count ?? 0) >= MAX_GROUPS) return GroupDenial.GROUP_DENIAL_TOO_MANY_GROUPS;

      const created = await transaction.query<{ groupId: string }>(
        `INSERT INTO groups (owner_id, name) VALUES ($1, $2)
         ON CONFLICT DO NOTHING RETURNING id::text AS "groupId"`,
        [ownerId, name],
      );
      const groupId = created.rows[0]?.groupId;
      if (!groupId) return GroupDenial.GROUP_DENIAL_NAME_TAKEN;
      return {
        groupId,
        name,
        members: 0,
        hasFriend: false,
        starter: StarterGroup.STARTER_GROUP_UNSPECIFIED,
      };
    });
  }

  async rename(ownerId: string, groupId: string, name: string): Promise<GroupDenial | undefined> {
    return inTransaction(this.pool, async (transaction) => {
      await lockPeopleStillHere(transaction, ownerId);
      const { rows } = await transaction.query<{ exists: boolean; taken: boolean }>(
        `SELECT
           EXISTS (SELECT FROM groups WHERE id = $2 AND owner_id = $1) AS exists,
           EXISTS (
             SELECT FROM groups WHERE owner_id = $1 AND lower(name) = lower($3) AND id <> $2
           ) AS taken`,
        [ownerId, groupId, name],
      );
      if (!rows[0]?.exists) return GroupDenial.GROUP_DENIAL_NO_GROUP;
      if (rows[0].taken) return GroupDenial.GROUP_DENIAL_NAME_TAKEN;
      // A starter group given a name keeps it, in every language.
      await transaction.query(
        'UPDATE groups SET name = $3, starter = NULL WHERE id = $2 AND owner_id = $1',
        [ownerId, groupId, name],
      );
      return undefined;
    });
  }

  async delete(ownerId: string, groupId: string): Promise<void> {
    await this.pool.query('DELETE FROM groups WHERE id = $2 AND owner_id = $1', [ownerId, groupId]);
  }

  /** Puts a friend in exactly these groups of the owner. False when they are not friends. */
  async setFor(ownerId: string, friendId: string, groupIds: string[]): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      // Holds the friendship, so ending it at the same moment waits for this.
      const { rowCount } = await transaction.query(
        'SELECT FROM friendships WHERE user_id = $1 AND friend_id = $2 FOR SHARE',
        [ownerId, friendId],
      );
      if (!rowCount) return false;
      await transaction.query(
        `DELETE FROM group_members
         WHERE owner_id = $1 AND friend_id = $2 AND NOT group_id = ANY($3::bigint[])`,
        [ownerId, friendId, groupIds],
      );
      await transaction.query(
        `INSERT INTO group_members (group_id, owner_id, friend_id)
         SELECT id, owner_id, $2 FROM groups WHERE owner_id = $1 AND id = ANY($3::bigint[])
         ON CONFLICT DO NOTHING`,
        [ownerId, friendId, groupIds],
      );
      return true;
    });
  }

  /** One more group for each of these friends; whoever is no friend, or no group of theirs, is left out. */
  async add(ownerId: string, groupId: string, friendIds: string[]): Promise<void> {
    await this.pool.query(
      `WITH held AS (
         -- Ending one of these friendships at the same moment waits for this.
         SELECT friend_id FROM friendships
         WHERE user_id = $1 AND friend_id = ANY($3::bigint[]) ORDER BY friend_id FOR SHARE
       )
       INSERT INTO group_members (group_id, owner_id, friend_id)
       SELECT groups.id, groups.owner_id, held.friend_id FROM groups, held
       WHERE groups.owner_id = $1 AND groups.id = $2
       ON CONFLICT DO NOTHING`,
      [ownerId, groupId, friendIds],
    );
  }

  /** The groups every account starts with, made once, even if the event comes twice. */
  async makeStarterGroups(transaction: PoolClient, ownerId: string): Promise<void> {
    const { rowCount } = await transaction.query(
      `UPDATE people SET starter_groups_made = true
       WHERE user_id = $1 AND NOT starter_groups_made`,
      [ownerId],
    );
    if (rowCount) {
      await transaction.query(
        `INSERT INTO groups (owner_id, starter) SELECT $1, unnest($2::text[])
         ON CONFLICT DO NOTHING`,
        [ownerId, STARTERS],
      );
    }
  }
}

/** How the database names each starter group, in the order they are shown. */
const STARTER_GROUPS = {
  best_friends: StarterGroup.STARTER_GROUP_BEST_FRIENDS,
  family: StarterGroup.STARTER_GROUP_FAMILY,
  friends: StarterGroup.STARTER_GROUP_FRIENDS,
  school: StarterGroup.STARTER_GROUP_SCHOOL,
  work: StarterGroup.STARTER_GROUP_WORK,
} as const;
type Starter = keyof typeof STARTER_GROUPS;
const STARTERS = Object.keys(STARTER_GROUPS);
