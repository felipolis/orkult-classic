import { Injectable } from '@nestjs/common';
import { type GetRelationResponse, PendingRequest, Relation } from '@orkult/contracts/friends';
import { Pool } from 'pg';
import { needsTheirEmail } from '../requests/requesters.js';
import { SEEN_BY_RECEIVER } from '../requests/requests.service.js';
import { RelationCache } from './relation-cache.js';

@Injectable()
export class RelationService {
  constructor(
    private readonly pool: Pool,
    private readonly cache: RelationCache,
  ) {}

  /** What the owner is to the viewer, in one query. */
  async between(viewerId: string, ownerId: string): Promise<GetRelationResponse> {
    if (viewerId === ownerId) {
      return {
        relation: Relation.RELATION_SELF,
        ownerIgnoresViewer: false,
        viewerIgnoresOwner: false,
        pending: PendingRequest.PENDING_REQUEST_NONE,
        bookmarked: false,
        needsEmail: false,
      };
    }
    return this.cache.get(viewerId, ownerId, () => this.load(viewerId, ownerId));
  }

  /**
   * Of these people, the viewer's friends and friends of friends, in one query: what the search
   * asks for every page of names it finds.
   */
  async among(
    viewerId: string,
    userIds: string[],
  ): Promise<{ friendIds: string[]; friendOfFriendIds: string[] }> {
    const { rows } = await this.pool.query<{ userId: string; friend: boolean }>(
      `SELECT DISTINCT ON (them.id) them.id::text AS "userId", mine.friend_id = them.id AS friend
       FROM unnest($2::bigint[]) AS them (id)
       JOIN friendships mine ON mine.user_id = $1
       LEFT JOIN friendships theirs ON theirs.user_id = mine.friend_id AND theirs.friend_id = them.id
       WHERE them.id <> $1 AND (mine.friend_id = them.id OR theirs.user_id IS NOT NULL)
       ORDER BY them.id, (mine.friend_id = them.id) DESC`,
      [viewerId, userIds],
    );
    return {
      friendIds: rows.filter(({ friend }) => friend).map(({ userId }) => userId),
      friendOfFriendIds: rows.filter(({ friend }) => !friend).map(({ userId }) => userId),
    };
  }

  private async load(viewerId: string, ownerId: string): Promise<GetRelationResponse> {
    const { rows } = await this.pool.query<{
      friends: boolean;
      friendOfFriend: boolean;
      ownerIgnores: boolean;
      viewerIgnores: boolean;
      requestFrom: string | null;
      bookmarked: boolean;
    }>(
      `SELECT
         EXISTS (SELECT FROM friendships WHERE user_id = $1 AND friend_id = $2) AS friends,
         EXISTS (
           SELECT FROM friendships mine
           JOIN friendships theirs ON theirs.user_id = mine.friend_id AND theirs.friend_id = $2
           WHERE mine.user_id = $1
         ) AS "friendOfFriend",
         EXISTS (SELECT FROM ignores WHERE user_id = $2 AND ignored_id = $1) AS "ownerIgnores",
         EXISTS (SELECT FROM ignores WHERE user_id = $1 AND ignored_id = $2) AS "viewerIgnores",
         (SELECT from_id::text FROM requests
          WHERE ((from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1))
            AND expires_at > now()
            -- The sender sees it waiting; a receiver who ignores or reported them does not.
            AND (to_id <> $1 OR ${SEEN_BY_RECEIVER})
          LIMIT 1) AS "requestFrom",
         EXISTS (
           SELECT FROM bookmarks WHERE user_id = $1 AND bookmarked_id = $2
         ) AS bookmarked`,
      [viewerId, ownerId],
    );
    const found = rows[0];
    if (!found) throw new Error('A query without FROM always has one row');

    let relation = Relation.RELATION_NONE;
    if (found.friends) relation = Relation.RELATION_FRIEND;
    else if (found.friendOfFriend) relation = Relation.RELATION_FRIEND_OF_FRIEND;

    let pending = PendingRequest.PENDING_REQUEST_NONE;
    if (found.requestFrom === viewerId) pending = PendingRequest.PENDING_REQUEST_FROM_VIEWER;
    else if (found.requestFrom === ownerId) pending = PendingRequest.PENDING_REQUEST_FROM_OWNER;

    return {
      relation,
      ownerIgnoresViewer: found.ownerIgnores,
      viewerIgnoresOwner: found.viewerIgnores,
      pending,
      bookmarked: found.bookmarked,
      needsEmail:
        relation === Relation.RELATION_NONE &&
        (await needsTheirEmail(this.pool, viewerId, ownerId)),
    };
  }
}
