import { Injectable } from '@nestjs/common';
import { type OwnershipOffer, RoleDenial } from '@orkult/contracts/communities';
import { MAX_CO_OWNERS, MAX_MODERATORS } from '@orkult/contracts/community-rules';
import { inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { holdCommunity } from '../communities/place.js';
import { CARD_COLUMNS, type CardRow, cardOf, type RoleName } from '../communities/rows.js';
import { powersOver } from './powers.js';

/** The roles given and taken away: the owner's changes only through an offer. */
export type GivenRole = Exclude<RoleName, 'owner'>;

const FULL: Partial<Record<RoleName, { most: number; denial: RoleDenial }>> = {
  moderator: { most: MAX_MODERATORS, denial: RoleDenial.ROLE_DENIAL_TOO_MANY_MODERATORS },
  'co-owner': { most: MAX_CO_OWNERS, denial: RoleDenial.ROLE_DENIAL_TOO_MANY_CO_OWNERS },
};

/**
 * The roles of a community. Every change holds the community's row until it ends, so two of them
 * never cross: the tenth moderator is the last, and an owner is never two.
 */
@Injectable()
export class RolesService {
  constructor(private readonly pool: Pool) {}

  /** Named already, or never: said again, nothing changes. */
  async setRole(
    viewerId: string,
    communityId: string,
    memberId: string,
    role: GivenRole,
  ): Promise<RoleDenial | 'done'> {
    return inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      const [mine, theirs] = await Promise.all([
        roleOf(transaction, communityId, viewerId),
        roleOf(transaction, communityId, memberId),
      ]);
      const powers = powersOver(mine, theirs, viewerId === memberId);
      const ofCoOwners = role === 'co-owner' || theirs === 'co-owner';
      if (mine !== 'owner' && (ofCoOwners || mine !== 'co-owner')) {
        return RoleDenial.ROLE_DENIAL_NOT_OWNER;
      }
      if (!(ofCoOwners ? powers.setCoOwner : powers.setModerator)) {
        return RoleDenial.ROLE_DENIAL_NOT_MEMBER;
      }
      const full = FULL[role];
      if (full && role !== theirs) {
        const { rows } = await transaction.query<{ count: number }>(
          'SELECT count(*)::int AS count FROM members WHERE community_id = $1 AND role = $2',
          [communityId, role],
        );
        if ((rows[0]?.count ?? 0) >= full.most) return full.denial;
      }
      await transaction.query(
        'UPDATE members SET role = $3 WHERE community_id = $1 AND user_id = $2',
        [communityId, memberId, role],
      );
      return 'done';
    });
  }

  /** A new offer replaces one not answered. */
  async offer(ownerId: string, communityId: string, toId: string): Promise<RoleDenial | 'offered'> {
    return inTransaction(this.pool, async (transaction) => {
      if (!(await this.holdAsOwner(transaction, communityId, ownerId))) {
        return RoleDenial.ROLE_DENIAL_NOT_OWNER;
      }
      const role = await roleOf(transaction, communityId, toId);
      if (!role || role === 'owner') return RoleDenial.ROLE_DENIAL_NOT_MEMBER;
      await transaction.query(
        `INSERT INTO ownership_offers (community_id, from_id, to_id) VALUES ($1, $2, $3)
         ON CONFLICT (community_id) DO UPDATE
         SET from_id = excluded.from_id, to_id = excluded.to_id, offered_at = now()`,
        [communityId, ownerId, toId],
      );
      return 'offered';
    });
  }

  async offersTo(userId: string): Promise<OwnershipOffer[]> {
    const { rows } = await this.pool.query<CardRow & { fromId: string; offeredAt: Date }>(
      `SELECT ${CARD_COLUMNS}, o.from_id::text AS "fromId", o.offered_at AS "offeredAt"
       FROM ownership_offers o JOIN communities c ON c.id = o.community_id
       WHERE o.to_id = $1 ORDER BY o.offered_at, c.id`,
      [userId],
    );
    return rows.map((row) => ({
      community: cardOf(row),
      fromId: row.fromId,
      offeredAt: row.offeredAt.getTime(),
    }));
  }

  /**
   * Accepted, the one who offered becomes a member and the one who accepts the owner: only if the
   * one who offered still owns it, and the other is still a member.
   */
  async answer(userId: string, communityId: string, accept: boolean): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      const { rows } = await transaction.query<{ fromId: string }>(
        `DELETE FROM ownership_offers WHERE community_id = $1 AND to_id = $2
         RETURNING from_id::text AS "fromId"`,
        [communityId, userId],
      );
      const offer = rows[0];
      if (!offer) return false;
      if (!accept) return true;
      const [from, to] = await Promise.all([
        roleOf(transaction, communityId, offer.fromId),
        roleOf(transaction, communityId, userId),
      ]);
      if (from !== 'owner' || !to) return false;
      await this.handOver(transaction, communityId, offer.fromId, userId);
      return true;
    });
  }

  /** A community without owner goes to the first member who asks. */
  async claim(userId: string, communityId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      const { rowCount: owned } = await transaction.query(
        `SELECT FROM members WHERE community_id = $1 AND role = 'owner'`,
        [communityId],
      );
      if (owned === 1 || !(await roleOf(transaction, communityId, userId))) return false;
      await this.handOver(transaction, communityId, undefined, userId);
      return true;
    });
  }

  async pending(userId: string): Promise<{ ownershipOffers: number; joinRequests: number }> {
    const { rows } = await this.pool.query<{ offers: number; requests: number }>(
      `SELECT
         (SELECT count(*) FROM ownership_offers WHERE to_id = $1)::int AS offers,
         (SELECT count(*) FROM join_requests r JOIN members m ON m.community_id = r.community_id
          WHERE m.user_id = $1 AND m.role <> 'member')::int AS requests`,
      [userId],
    );
    return { ownershipOffers: rows[0]?.offers ?? 0, joinRequests: rows[0]?.requests ?? 0 };
  }

  private async handOver(
    transaction: PoolClient,
    communityId: string,
    fromId: string | undefined,
    toId: string,
  ): Promise<void> {
    if (fromId) {
      await transaction.query(
        `UPDATE members SET role = 'member' WHERE community_id = $1 AND user_id = $2`,
        [communityId, fromId],
      );
    }
    await transaction.query(
      `UPDATE members SET role = 'owner' WHERE community_id = $1 AND user_id = $2`,
      [communityId, toId],
    );
    await transaction.query('DELETE FROM ownership_offers WHERE community_id = $1', [communityId]);
  }

  private async holdAsOwner(
    transaction: PoolClient,
    communityId: string,
    ownerId: string,
  ): Promise<boolean> {
    await holdCommunity(transaction, communityId);
    return (await roleOf(transaction, communityId, ownerId)) === 'owner';
  }
}

export async function roleOf(
  database: Pool | PoolClient,
  communityId: string,
  userId: string,
): Promise<RoleName | undefined> {
  const { rows } = await database.query<{ role: RoleName }>(
    'SELECT role FROM members WHERE community_id = $1 AND user_id = $2',
    [communityId, userId],
  );
  return rows[0]?.role;
}
