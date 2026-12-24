import { Injectable } from '@nestjs/common';
import {
  JoinOutcome,
  type JoinRequestEntry,
  type ListMessageRecipientsResponse,
  type Member,
  MembersMessageDenial,
} from '@orkult/contracts/communities';
import {
  MAX_MEMBERSHIPS,
  MEMBERS_MESSAGE_LIMIT,
  PER_PAGE,
  REQUESTS_PER_PAGE,
} from '@orkult/contracts/community-rules';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { ProfilesClient } from '../clients/profiles.client.js';
import { membershipsOf } from '../communities/communities.service.js';
import { holdCommunity, moderates, placeOf } from '../communities/place.js';
import { ROLE_OF, type RoleName } from '../communities/rows.js';
import { isErased } from '../lifecycle/erased.js';

/**
 * Takes someone in, counted at once in the community. One person's memberships wait for each
 * other, so the limit holds however many arrive at once.
 */
export async function admit(
  transaction: PoolClient,
  communityId: string,
  userId: string,
): Promise<JoinOutcome> {
  if (await isErased(transaction, userId)) return JoinOutcome.JOIN_OUTCOME_NO_PROFILE;
  if ((await membershipsOf(transaction, userId)) >= MAX_MEMBERSHIPS) {
    return JoinOutcome.JOIN_OUTCOME_TOO_MANY;
  }
  const { rowCount } = await transaction.query(
    `INSERT INTO members (community_id, user_id, role) VALUES ($1, $2, 'member')
     ON CONFLICT DO NOTHING`,
    [communityId, userId],
  );
  if (rowCount === 0) return JoinOutcome.JOIN_OUTCOME_ALREADY_MEMBER;
  await transaction.query('UPDATE communities SET member_count = member_count + 1 WHERE id = $1', [
    communityId,
  ]);
  return JoinOutcome.JOIN_OUTCOME_JOINED;
}

/**
 * Takes a member out, uncounted at once, the owner aside. An offer of the community to them goes
 * with them. The community is held. False when there was no such member.
 */
export async function takeOut(
  transaction: PoolClient,
  communityId: string,
  userId: string,
): Promise<boolean> {
  const { rowCount } = await transaction.query(
    `DELETE FROM members WHERE community_id = $1 AND user_id = $2 AND role <> 'owner'`,
    [communityId, userId],
  );
  if (rowCount === 0) return false;
  await transaction.query('UPDATE communities SET member_count = member_count - 1 WHERE id = $1', [
    communityId,
  ]);
  await transaction.query('DELETE FROM ownership_offers WHERE community_id = $1 AND to_id = $2', [
    communityId,
    userId,
  ]);
  return true;
}

/** Joining, leaving, the list of members and the requests of moderated communities. */
@Injectable()
export class MembersService {
  constructor(
    private readonly pool: Pool,
    private readonly profiles: ProfilesClient,
  ) {}

  async join(userId: string, communityId: string): Promise<JoinOutcome> {
    if (!(await this.profiles.hasProfile(userId))) return JoinOutcome.JOIN_OUTCOME_NO_PROFILE;
    return inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      // Held, so someone being banned right now does not slip in.
      await holdCommunity(transaction, communityId);
      const place = await placeOf(transaction, communityId, userId);
      if (!place) return JoinOutcome.JOIN_OUTCOME_NO_COMMUNITY;
      if (place.role) return JoinOutcome.JOIN_OUTCOME_ALREADY_MEMBER;
      if (place.banned) return JoinOutcome.JOIN_OUTCOME_BANNED;
      switch (place.community.access) {
        case 'open':
          return admit(transaction, communityId, userId);
        case 'validated':
          return JoinOutcome.JOIN_OUTCOME_NEEDS_ADDRESS;
        case 'moderated':
          return this.ask(transaction, communityId, userId);
      }
    });
  }

  private async ask(
    transaction: PoolClient,
    communityId: string,
    userId: string,
  ): Promise<JoinOutcome> {
    if (await isErased(transaction, userId)) return JoinOutcome.JOIN_OUTCOME_NO_PROFILE;
    if ((await membershipsOf(transaction, userId)) >= MAX_MEMBERSHIPS) {
      return JoinOutcome.JOIN_OUTCOME_TOO_MANY;
    }
    await transaction.query(
      'INSERT INTO join_requests (community_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [communityId, userId],
    );
    return JoinOutcome.JOIN_OUTCOME_REQUESTED;
  }

  /**
   * A member, a moderator, or someone who only asked: all leave alike. The owner hands the
   * community over first.
   */
  async leave(userId: string, communityId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      await holdCommunity(transaction, communityId);
      await transaction.query(
        'DELETE FROM join_requests WHERE community_id = $1 AND user_id = $2',
        [communityId, userId],
      );
      if (await takeOut(transaction, communityId, userId)) return true;
      const { rowCount: owns } = await transaction.query(
        `SELECT FROM members WHERE community_id = $1 AND user_id = $2`,
        [communityId, userId],
      );
      return owns === 0;
    });
  }

  /** The newest first [inferred]: the list of 2008 is not in any capture. */
  async members(communityId: string, page: number): Promise<{ members: Member[]; total: number }> {
    const [list, total] = await Promise.all([
      this.pool.query<{ userId: string; role: RoleName; joinedAt: Date }>(
        `SELECT user_id::text AS "userId", role, joined_at AS "joinedAt" FROM members
         WHERE community_id = $1 ORDER BY joined_at DESC, user_id LIMIT $2 OFFSET $3`,
        [communityId, PER_PAGE, (page - 1) * PER_PAGE],
      ),
      this.pool.query<{ count: number }>(
        'SELECT member_count AS count FROM communities WHERE id = $1',
        [communityId],
      ),
    ]);
    return {
      members: list.rows.map(({ userId, role, joinedAt }) => ({
        userId,
        role: ROLE_OF[role],
        joinedAt: joinedAt.getTime(),
      })),
      total: total.rows[0]?.count ?? 0,
    };
  }

  /**
   * Everyone a message to the members goes to, read in one go: the rule allows fewer than 1,000.
   * Read in one transaction with the community, so the list is the one the rule was checked on.
   */
  async messageRecipients(
    communityId: string,
    senderId: string,
  ): Promise<ListMessageRecipientsResponse> {
    const denied = (value: MembersMessageDenial): ListMessageRecipientsResponse => ({
      outcome: { $case: 'denial', value },
    });
    return inTransaction(this.pool, async (transaction) => {
      await transaction.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const place = await placeOf(transaction, communityId, senderId);
      if (!place) return denied(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_NO_COMMUNITY);
      if (!moderates(place)) {
        return denied(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_NOT_MODERATOR);
      }
      const { community } = place;
      if (community.access !== 'moderated' || !community.membersMessage) {
        return denied(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_TURNED_OFF);
      }
      if (community.memberCount >= MEMBERS_MESSAGE_LIMIT) {
        return denied(MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_TOO_MANY_MEMBERS);
      }
      const { rows } = await transaction.query<{ userId: string }>(
        `SELECT user_id::text AS "userId" FROM members WHERE community_id = $1 AND user_id <> $2`,
        [communityId, senderId],
      );
      return {
        outcome: { $case: 'recipients', value: { userIds: rows.map(({ userId }) => userId) } },
      };
    });
  }

  /**
   * The oldest first, so whoever asked first is answered first, as many as fit a page: those
   * answered, the next come. Only for whoever may answer them.
   */
  async requests(
    communityId: string,
    viewerId: string,
  ): Promise<{ requests: JoinRequestEntry[]; total: number }> {
    const place = await placeOf(this.pool, communityId, viewerId);
    if (!place || !moderates(place)) return { requests: [], total: 0 };
    const [list, total] = await Promise.all([
      this.pool.query<{ userId: string; askedAt: Date }>(
        `SELECT user_id::text AS "userId", asked_at AS "askedAt" FROM join_requests
         WHERE community_id = $1 ORDER BY asked_at, user_id LIMIT $2`,
        [communityId, REQUESTS_PER_PAGE],
      ),
      this.pool.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM join_requests WHERE community_id = $1',
        [communityId],
      ),
    ]);
    return {
      requests: list.rows.map(({ userId, askedAt }) => ({ userId, askedAt: askedAt.getTime() })),
      total: total.rows[0]?.count ?? 0,
    };
  }

  /** One person after another, each on their own: one gone or full never holds back the others. */
  async answerAll(
    communityId: string,
    viewerId: string,
    userIds: string[],
    accept: boolean,
  ): Promise<{ answered: number; full: number }> {
    const count = { answered: 0, full: 0, gone: 0 };
    for (const userId of new Set(userIds)) {
      count[await this.answer(communityId, viewerId, userId, accept)] += 1;
    }
    return { answered: count.answered, full: count.full };
  }

  /**
   * The request goes either way. Accepted, the person comes in; if they reached the limit of
   * communities meanwhile, the request stays for later. Two moderators answering at once: only
   * one finds the request.
   */
  private async answer(
    communityId: string,
    viewerId: string,
    userId: string,
    accept: boolean,
  ): Promise<'answered' | 'full' | 'gone'> {
    return inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await holdCommunity(transaction, communityId);
      const place = await placeOf(transaction, communityId, viewerId, true);
      if (!place || !moderates(place)) return 'gone';
      // The request goes first: it counts in the person's limit, and becomes the membership.
      const { rows } = await transaction.query<{ askedAt: Date }>(
        `DELETE FROM join_requests WHERE community_id = $1 AND user_id = $2
         RETURNING asked_at AS "askedAt"`,
        [communityId, userId],
      );
      const request = rows[0];
      if (!request) return 'gone';
      if (
        accept &&
        (await admit(transaction, communityId, userId)) === JoinOutcome.JOIN_OUTCOME_TOO_MANY
      ) {
        // Back in its place in the queue, for when the person leaves another community.
        await transaction.query(
          'INSERT INTO join_requests (community_id, user_id, asked_at) VALUES ($1, $2, $3)',
          [communityId, userId, request.askedAt],
        );
        return 'full';
      }
      return 'answered';
    });
  }
}
