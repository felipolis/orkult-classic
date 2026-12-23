import { Injectable } from '@nestjs/common';
import { AnswerOutcome, type FriendRequest, RequestOutcome } from '@orkult/contracts/friends';
import {
  MAX_FRIENDS,
  REQUEST_LIFETIME_DAYS,
  REQUESTS_PER_DAY,
  REQUESTS_SHOWN,
} from '@orkult/contracts/people-rules';
import { Flood, type FloodLimit, inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { announceFriends, pairKey } from '../events/announce.js';
import { befriend, friendCount, lockPeopleStillHere } from '../people/people.js';
import { RelationCache } from '../relation/relation-cache.js';
import { askedFrom, needsTheirEmail } from './requesters.js';

/**
 * Leaves out of a query on `requests` the ones the receiver reported as spam, and those from
 * someone they ignore. They stay kept, so the sender cannot tell; when the receiver stops
 * ignoring, they show up again.
 */
export const SEEN_BY_RECEIVER = `requests.reported_at IS NULL AND NOT EXISTS (
  SELECT FROM ignores WHERE user_id = requests.to_id AND ignored_id = requests.from_id
)`;

const REQUESTS: FloodLimit = {
  name: 'friends:requests',
  times: REQUESTS_PER_DAY,
  everySeconds: 24 * 60 * 60,
};

@Injectable()
export class RequestsService {
  constructor(
    private readonly pool: Pool,
    private readonly cache: RelationCache,
    private readonly flood: Flood,
  ) {}

  /**
   * Asks to be friends. When the other person had already asked, they become friends right
   * away. The request of someone who is ignored is kept as any other, so they see it waiting, but
   * it never reaches the person who ignores them (see {@link SEEN_BY_RECEIVER}).
   */
  async request(
    fromId: string,
    toId: string,
    message: string,
    knowsEmail: boolean,
  ): Promise<RequestOutcome> {
    const outcome = await inTransaction(this.pool, async (transaction) => {
      // Someone who just left: there is nobody to ask any more.
      if (!(await lockPeopleStillHere(transaction, fromId, toId)))
        return RequestOutcome.REQUEST_OUTCOME_SENT;
      const { rows } = await transaction.query<{
        friends: boolean;
        youIgnore: boolean;
        ignoresYou: boolean;
        askedYou: boolean;
      }>(
        `SELECT
           EXISTS (SELECT FROM friendships WHERE user_id = $1 AND friend_id = $2) AS friends,
           EXISTS (SELECT FROM ignores WHERE user_id = $1 AND ignored_id = $2) AS "youIgnore",
           EXISTS (SELECT FROM ignores WHERE user_id = $2 AND ignored_id = $1) AS "ignoresYou",
           EXISTS (
             SELECT FROM requests WHERE from_id = $2 AND to_id = $1 AND expires_at > now()
           ) AS "askedYou"`,
        [fromId, toId],
      );
      const between = rows[0];
      if (!between) throw new Error('A query without FROM always has one row');
      if (between.friends) return RequestOutcome.REQUEST_OUTCOME_ALREADY_FRIENDS;
      if (between.youIgnore) return RequestOutcome.REQUEST_OUTCOME_YOU_IGNORE;
      // Also when the other person ignores the asker: their own request, made before, still holds.
      if (between.askedYou) {
        const made = await makeFriends(transaction, toId, fromId, []);
        return made
          ? RequestOutcome.REQUEST_OUTCOME_BECAME_FRIENDS
          : RequestOutcome.REQUEST_OUTCOME_TOO_MANY_FRIENDS;
      }
      if ((await friendCount(transaction, fromId)) >= MAX_FRIENDS) {
        return RequestOutcome.REQUEST_OUTCOME_TOO_MANY_FRIENDS;
      }

      if (!knowsEmail && (await needsTheirEmail(transaction, fromId, toId))) {
        return RequestOutcome.REQUEST_OUTCOME_NEEDS_EMAIL;
      }

      if (await this.flood.tooFast(REQUESTS, fromId)) {
        return RequestOutcome.REQUEST_OUTCOME_TOO_MANY_TODAY;
      }

      // Asking again while the first request waits changes nothing and tells nobody.
      const { rowCount } = await transaction.query(
        `INSERT INTO requests (from_id, to_id, message, expires_at)
         VALUES ($1, $2, $3, now() + $4 * interval '1 day')
         ON CONFLICT (from_id, to_id) DO UPDATE
           SET message = excluded.message, sent_at = now(), expires_at = excluded.expires_at,
               reported_at = NULL
           WHERE requests.expires_at <= now()`,
        [fromId, toId, message, REQUEST_LIFETIME_DAYS],
      );
      if (rowCount && !between.ignoresYou) {
        await announceFriends(transaction, toId, {
          $case: 'requestSent',
          value: { fromUserId: fromId, toUserId: toId, message },
        });
      }
      return RequestOutcome.REQUEST_OUTCOME_SENT;
    });
    await this.cache.changed(fromId, toId);
    return outcome;
  }

  async answer(
    userId: string,
    fromId: string,
    accept: boolean,
    groupIds: string[],
  ): Promise<AnswerOutcome> {
    const outcome = await inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, userId, fromId))) {
        return AnswerOutcome.ANSWER_OUTCOME_NO_REQUEST;
      }
      const { rowCount } = await transaction.query(
        `SELECT FROM requests
         WHERE from_id = $1 AND to_id = $2 AND expires_at > now() AND ${SEEN_BY_RECEIVER}`,
        [fromId, userId],
      );
      if (!rowCount) return AnswerOutcome.ANSWER_OUTCOME_NO_REQUEST;
      if (!accept) {
        await transaction.query('DELETE FROM requests WHERE from_id = $1 AND to_id = $2', [
          fromId,
          userId,
        ]);
        return AnswerOutcome.ANSWER_OUTCOME_DECLINED;
      }
      const made = await makeFriends(transaction, fromId, userId, groupIds);
      return made
        ? AnswerOutcome.ANSWER_OUTCOME_FRIENDS
        : AnswerOutcome.ANSWER_OUTCOME_TOO_MANY_FRIENDS;
    });
    await this.cache.changed(userId, fromId);
    return outcome;
  }

  requesters(userId: string): Promise<string[]> {
    return askedFrom(this.pool, userId);
  }

  /** From these countries on; none lets anyone ask. Requests already waiting stay. */
  async setRequesters(userId: string, countries: string[]): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, userId))) return;
      await transaction.query('UPDATE people SET asked_from = $2 WHERE user_id = $1', [
        userId,
        countries.length > 0 ? countries : null,
      ]);
    });
    await this.cache.changed(userId);
  }

  async received(userId: string): Promise<FriendRequest[]> {
    const { rows } = await this.pool.query<FriendRequest>(
      `SELECT from_id::text AS "fromUserId", message FROM requests
       WHERE to_id = $1 AND expires_at > now() AND ${SEEN_BY_RECEIVER}
       ORDER BY sent_at DESC LIMIT $2`,
      [userId, REQUESTS_SHOWN],
    );
    return rows;
  }
}

/**
 * Makes two people friends, unless one of them already has the most friends there may be.
 * The rows of both must be locked. Requests either way are over.
 */
async function makeFriends(
  transaction: PoolClient,
  requesterId: string,
  accepterId: string,
  groupIds: string[],
): Promise<boolean> {
  for (const userId of [requesterId, accepterId]) {
    if ((await friendCount(transaction, userId)) >= MAX_FRIENDS) return false;
  }
  await transaction.query(
    `DELETE FROM requests
     WHERE (from_id = $1 AND to_id = $2) OR (from_id = $2 AND to_id = $1)`,
    [requesterId, accepterId],
  );
  await befriend(transaction, requesterId, accepterId);
  // Only groups of whoever accepts: someone else's group id is left out.
  await transaction.query(
    `INSERT INTO group_members (group_id, owner_id, friend_id)
     SELECT id, owner_id, $3 FROM groups WHERE owner_id = $1 AND id = ANY($2::bigint[])
     ON CONFLICT DO NOTHING`,
    [accepterId, groupIds, requesterId],
  );
  await announceFriends(transaction, pairKey(requesterId, accepterId), {
    $case: 'created',
    value: { requesterId, accepterId },
  });
  return true;
}
