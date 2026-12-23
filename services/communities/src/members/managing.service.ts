import { Injectable } from '@nestjs/common';
import { type GetMemberResponse, Role } from '@orkult/contracts/communities';
import { PER_PAGE } from '@orkult/contracts/community-rules';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { holdCommunity, moderates, placeOf } from '../communities/place.js';
import { ROLE_OF } from '../communities/rows.js';
import { isErased } from '../lifecycle/erased.js';
import { powersOver } from '../roles/powers.js';
import { roleOf } from '../roles/roles.service.js';
import { takeOut } from './members.service.js';

/** The page behind the icon beside a member's name (Help 16608 and 11724, 2008). */
@Injectable()
export class ManagingService {
  constructor(private readonly pool: Pool) {}

  /** What the viewer may do about someone; whoever looks after nothing is told nothing. */
  async get(communityId: string, viewerId: string, memberId: string): Promise<GetMemberResponse> {
    const { theirs, banned, powers } = await this.between(
      this.pool,
      communityId,
      viewerId,
      memberId,
    );
    return {
      role: theirs ? ROLE_OF[theirs] : Role.ROLE_UNSPECIFIED,
      banned: banned && powers.ban,
      powers,
    };
  }

  /** "remover da comunidade": they may join again. */
  async remove(communityId: string, viewerId: string, memberId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      const { powers } = await this.between(transaction, communityId, viewerId, memberId);
      return powers.remove && (await takeOut(transaction, communityId, memberId));
    });
  }

  /**
   * "banir da comunidade": out, their request to join too, and not in again until unbanned.
   * Someone who left before may be banned as well.
   */
  async ban(communityId: string, viewerId: string, memberId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, memberId);
      await holdCommunity(transaction, communityId);
      const { powers, banned } = await this.between(transaction, communityId, viewerId, memberId);
      if (!powers.ban || banned || (await isErased(transaction, memberId))) return false;
      await takeOut(transaction, communityId, memberId);
      await transaction.query(
        'DELETE FROM join_requests WHERE community_id = $1 AND user_id = $2',
        [communityId, memberId],
      );
      // The links sent before no longer open the door; they still count for the day.
      await transaction.query(
        'UPDATE validations SET used = true WHERE community_id = $1 AND user_id = $2',
        [communityId, memberId],
      );
      await transaction.query('INSERT INTO bans (community_id, user_id) VALUES ($1, $2)', [
        communityId,
        memberId,
      ]);
      return true;
    });
  }

  async unban(communityId: string, viewerId: string, memberId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      const { powers } = await this.between(transaction, communityId, viewerId, memberId);
      if (!powers.ban) return false;
      const { rowCount } = await transaction.query(
        'DELETE FROM bans WHERE community_id = $1 AND user_id = $2',
        [communityId, memberId],
      );
      return rowCount === 1;
    });
  }

  /** The latest banned first. */
  async banned(
    communityId: string,
    viewerId: string,
    page: number,
  ): Promise<{ userIds: string[]; total: number }> {
    const place = await placeOf(this.pool, communityId, viewerId);
    if (!place || !moderates(place)) return { userIds: [], total: 0 };
    const [list, total] = await Promise.all([
      this.pool.query<{ userId: string }>(
        `SELECT user_id::text AS "userId" FROM bans WHERE community_id = $1
         ORDER BY banned_at DESC, user_id LIMIT $2 OFFSET $3`,
        [communityId, PER_PAGE, (page - 1) * PER_PAGE],
      ),
      this.pool.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM bans WHERE community_id = $1',
        [communityId],
      ),
    ]);
    return { userIds: list.rows.map(({ userId }) => userId), total: total.rows[0]?.count ?? 0 };
  }

  private async between(
    database: Pool | PoolClient,
    communityId: string,
    viewerId: string,
    memberId: string,
  ) {
    const [mine, theirs, ban] = await Promise.all([
      roleOf(database, communityId, viewerId),
      roleOf(database, communityId, memberId),
      database.query('SELECT FROM bans WHERE community_id = $1 AND user_id = $2', [
        communityId,
        memberId,
      ]),
    ]);
    return {
      theirs,
      banned: ban.rowCount === 1,
      powers: powersOver(mine, theirs, viewerId === memberId),
    };
  }
}
