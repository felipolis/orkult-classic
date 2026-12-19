import { Injectable } from '@nestjs/common';
import { type GetRelationResponse, PendingRequest, Relation } from '@orkult/contracts/friends';
import { Pool } from 'pg';
import { HIDDEN_FROM_IGNORER } from '../requests/requests.service.js';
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
      };
    }
    return this.cache.get(viewerId, ownerId, () => this.load(viewerId, ownerId));
  }

  private async load(viewerId: string, ownerId: string): Promise<GetRelationResponse> {
    const { rows } = await this.pool.query<{
      friends: boolean;
      friendOfFriend: boolean;
      ownerIgnores: boolean;
      viewerIgnores: boolean;
      requestFrom: string | null;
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
            -- The sender sees it waiting; a receiver who ignores them does not see it.
            AND (to_id <> $1 OR ${HIDDEN_FROM_IGNORER})
          LIMIT 1) AS "requestFrom"`,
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
    };
  }
}
