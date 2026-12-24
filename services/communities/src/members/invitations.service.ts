import { Injectable } from '@nestjs/common';
import { InviteDenial } from '@orkult/contracts/communities';
import { CommunityInvitation } from '@orkult/contracts/communities-events';
import { announce, Flood, type FloodLimit, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { FriendsClient } from '../clients/friends.client.js';
import { placeOf } from '../communities/place.js';

/** Invitations one person sends in an hour, whatever the communities [inferred]. */
const INVITATIONS: FloodLimit = {
  name: 'communities:invitations',
  times: 20,
  everySeconds: 60 * 60,
};

/**
 * "convidar amigos": a member asks friends into a community. Nothing is kept here: Notificações
 * tells each friend, once for each who invites, by e-mail or message as they chose (blog,
 * 11/10/2007), and they join as anyone does.
 */
@Injectable()
export class InvitationsService {
  constructor(
    private readonly pool: Pool,
    private readonly friends: FriendsClient,
    private readonly flood: Flood,
  ) {}

  /** Those not in it yet, asked by a member; the banned count as outside, and nothing says so. */
  async outside(communityId: string, inviterId: string, friendIds: string[]): Promise<string[]> {
    const place = await placeOf(this.pool, communityId, inviterId);
    if (!place?.role) return [];
    const { rows } = await this.pool.query<{ userId: string }>(
      `SELECT id::text AS "userId" FROM unnest($2::bigint[]) AS friends (id)
       WHERE NOT EXISTS (SELECT FROM members WHERE community_id = $1 AND user_id = id)`,
      [communityId, friendIds],
    );
    return rows.map(({ userId }) => userId);
  }

  async invite(
    communityId: string,
    inviterId: string,
    friendIds: string[],
  ): Promise<{ invited: number } | InviteDenial> {
    const place = await placeOf(this.pool, communityId, inviterId);
    if (!place?.role) return InviteDenial.INVITE_DENIAL_NOT_MEMBER;
    if (await this.flood.tooFast(INVITATIONS, inviterId)) {
      return InviteDenial.INVITE_DENIAL_TOO_FAST;
    }
    const friends = await this.friends.closeFriends(inviterId, [...new Set(friendIds)]);
    return inTransaction(this.pool, async (transaction) => {
      // Those already in hear nothing of it. Nor do the banned, but they count: a smaller number
      // would tell whoever invites that they are.
      const { rows } = await transaction.query<{ userId: string; banned: boolean }>(
        `SELECT id::text AS "userId",
           EXISTS (SELECT FROM bans WHERE community_id = $1 AND user_id = id) AS banned
         FROM unnest($2::bigint[]) AS friends (id)
         WHERE NOT EXISTS (SELECT FROM members WHERE community_id = $1 AND user_id = id)`,
        [communityId, friends],
      );
      const userIds = rows.filter(({ banned }) => !banned).map(({ userId }) => userId);
      if (userIds.length) {
        await announce(transaction, {
          topic: 'communities.invitations',
          key: inviterId,
          payload: CommunityInvitation.encode({
            communityId,
            communityName: place.community.name,
            inviterId,
            userIds,
          }).finish(),
        });
      }
      return { invited: rows.length };
    });
  }
}
