import { Injectable } from '@nestjs/common';
import { FANS_PER_PAGE, KARMA_SHOWN_FROM, MAX_KARMA } from '@orkult/contracts/people-rules';
import { type Given, type Karma, RatingDenial } from '@orkult/contracts/profiles';
import { ProfileEvent } from '@orkult/contracts/profiles-events';
import { announce, inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { FriendsClient } from '../viewing/friends.client.js';

type Scores = { trusty: number; cool: number; sexy: number };
type Totals = Scores & { fans: number; raters: number };

const NOTHING: Scores = { trusty: 0, cool: 0, sexy: 0 };

/**
 * Fans and karma. Both are only between friends and last as long as the friendship. The
 * totals a profile shows change in the same transaction as the rows they count.
 */
@Injectable()
export class RatingsService {
  constructor(
    private readonly pool: Pool,
    private readonly friends: FriendsClient,
  ) {}

  /** Whoever the idol ignores becomes a fan like any other, but the idol is not told. */
  async setFan(fanId: string, idolId: string, fan: boolean): Promise<RatingDenial | undefined> {
    const { bIgnoresA: ignored } = await this.friends.eitherIgnores(fanId, idolId);
    return this.betweenFriends(fanId, idolId, async (transaction) => {
      const { rowCount } = await (fan
        ? transaction.query(
            'INSERT INTO fans (idol_id, fan_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [idolId, fanId],
          )
        : transaction.query('DELETE FROM fans WHERE idol_id = $1 AND fan_id = $2', [
            idolId,
            fanId,
          ]));
      if (!rowCount) return;
      await addTotals(transaction, idolId, { fans: fan ? 1 : -1 });
      if (!fan || ignored) return;
      await announce(transaction, {
        topic: 'profiles',
        key: idolId,
        payload: ProfileEvent.encode({
          event: { $case: 'fanAdded', value: { fanId, idolId } },
        }).finish(),
      });
    });
  }

  async rate(raterId: string, ratedId: string, given: Scores): Promise<RatingDenial | undefined> {
    return this.betweenFriends(raterId, ratedId, async (transaction) => {
      if (given.trusty + given.cool + given.sexy === 0) {
        await removeRating(transaction, ratedId, raterId);
        return;
      }
      // PostgreSQL 18 gives back the row as it was: absent before, its columns are null.
      const { rows } = await transaction.query<{ [K in keyof Scores]: number | null }>(
        `INSERT INTO ratings (rated_id, rater_id, trusty, cool, sexy) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (rated_id, rater_id)
         DO UPDATE SET trusty = excluded.trusty, cool = excluded.cool, sexy = excluded.sexy
         RETURNING old.trusty, old.cool, old.sexy`,
        [ratedId, raterId, given.trusty, given.cool, given.sexy],
      );
      const before = rows[0];
      const fresh = before?.trusty == null;
      await addTotals(transaction, ratedId, {
        raters: fresh ? 1 : 0,
        trusty: given.trusty - (before?.trusty ?? 0),
        cool: given.cool - (before?.cool ?? 0),
        sexy: given.sexy - (before?.sexy ?? 0),
      });
    });
  }

  /** A page of someone's fans, the newest first. One the staff removed is not counted. */
  async fansOf(idolId: string, page: number): Promise<{ fanIds: string[]; total: number }> {
    const { rows } = await this.pool.query<{ fanId: string; total: number }>(
      `SELECT fan_id::text AS "fanId", (count(*) OVER ())::integer AS total
       FROM fans JOIN general ON general.user_id = fan_id
       WHERE idol_id = $1 AND NOT removed
       ORDER BY added_at DESC, fan_id LIMIT $2 OFFSET $3`,
      [idolId, FANS_PER_PAGE, (page - 1) * FANS_PER_PAGE],
    );
    return { fanIds: rows.map(({ fanId }) => fanId), total: rows[0]?.total ?? 0 };
  }

  /** What the rater gave each person, in the order asked. */
  async given(raterId: string, userIds: string[]): Promise<Given[]> {
    const [fans, ratings] = await Promise.all([
      this.pool.query<{ idolId: string }>(
        `SELECT idol_id::text AS "idolId" FROM fans
         WHERE fan_id = $1 AND idol_id = ANY($2::bigint[])`,
        [raterId, userIds],
      ),
      this.pool.query<Scores & { ratedId: string }>(
        `SELECT rated_id::text AS "ratedId", trusty, cool, sexy FROM ratings
         WHERE rater_id = $1 AND rated_id = ANY($2::bigint[])`,
        [raterId, userIds],
      ),
    ]);
    const isFan = new Set(fans.rows.map(({ idolId }) => idolId));
    const scores = new Map(ratings.rows.map(({ ratedId, ...given }) => [ratedId, given]));
    return userIds.map((userId) => ({
      userId,
      fan: isFan.has(userId),
      ...(scores.get(userId) ?? NOTHING),
    }));
  }

  /** What the profile shows: the number of fans, and the karma once enough people rated. */
  async shown(userId: string): Promise<{ fans: number; karma?: Karma }> {
    const { rows } = await this.pool.query<Totals>(
      'SELECT fans, raters, trusty, cool, sexy FROM rating_totals WHERE user_id = $1',
      [userId],
    );
    const totals = rows[0];
    if (!totals) return { fans: 0 };
    if (totals.raters < KARMA_SHOWN_FROM) return { fans: totals.fans };
    const percent = (sum: number) => Math.round((sum / totals.raters / MAX_KARMA) * 100);
    return {
      fans: totals.fans,
      karma: {
        trusty: percent(totals.trusty),
        cool: percent(totals.cool),
        sexy: percent(totals.sexy),
      },
    };
  }

  /** Amigos said the two are no longer friends: what each gave the other goes. */
  async friendshipEnded(a: string, b: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const [low, high] = await lockBoth(transaction, a, b);
      await transaction.query(
        'INSERT INTO friendship_ends (low_id, high_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [low, high],
      );
      for (const [from, to] of [
        [a, b],
        [b, a],
      ] as const) {
        await removeGiven(transaction, from, to);
      }
    });
  }

  /** Friends again: fans and karma are allowed again. */
  async friendshipMade(a: string, b: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const [low, high] = await lockBoth(transaction, a, b);
      await transaction.query('DELETE FROM friendship_ends WHERE low_id = $1 AND high_id = $2', [
        low,
        high,
      ]);
    });
  }

  /**
   * Amigos says whether the two are friends; inside the transaction, both still have a profile
   * and no word of the friendship ending has come since. Both people stay locked until the end,
   * so an erasing or the end of the friendship waits, and the rows never outlive either.
   */
  private async betweenFriends(
    giverId: string,
    receiverId: string,
    change: (transaction: PoolClient) => Promise<void>,
  ): Promise<RatingDenial | undefined> {
    const notFriends = RatingDenial.RATING_DENIAL_NOT_FRIENDS;
    if (giverId === receiverId || !(await this.friends.areFriends(giverId, receiverId))) {
      return notFriends;
    }
    return inTransaction(this.pool, async (transaction) => {
      const [low, high] = await lockBoth(transaction, giverId, receiverId);
      const { rows } = await transaction.query<{ allowed: boolean }>(
        `SELECT (SELECT count(*) FROM general WHERE user_id IN ($1, $2) AND NOT removed) = 2
            AND NOT EXISTS (SELECT FROM friendship_ends WHERE low_id = $1 AND high_id = $2)
            AS allowed`,
        [low, high],
      );
      if (!rows[0]?.allowed) return notFriends;
      await change(transaction);
      return undefined;
    });
  }
}

/** Everything this person gave and received, and their totals, as their profile is erased. */
export async function eraseRatings(transaction: PoolClient, userId: string): Promise<void> {
  const { rows: idols } = await transaction.query<{ idolId: string }>(
    'DELETE FROM fans WHERE fan_id = $1 RETURNING idol_id::text AS "idolId"',
    [userId],
  );
  for (const { idolId } of idols) await addTotals(transaction, idolId, { fans: -1 });
  const { rows: rated } = await transaction.query<Scores & { ratedId: string }>(
    `DELETE FROM ratings WHERE rater_id = $1
     RETURNING rated_id::text AS "ratedId", trusty, cool, sexy`,
    [userId],
  );
  for (const { ratedId, ...scores } of rated) {
    await addTotals(transaction, ratedId, { raters: -1, ...negative(scores) });
  }
  await transaction.query('DELETE FROM fans WHERE idol_id = $1', [userId]);
  await transaction.query('DELETE FROM ratings WHERE rated_id = $1', [userId]);
  await transaction.query('DELETE FROM rating_totals WHERE user_id = $1', [userId]);
  await transaction.query('DELETE FROM friendship_ends WHERE low_id = $1 OR high_id = $1', [
    userId,
  ]);
}

async function removeGiven(transaction: PoolClient, from: string, to: string): Promise<void> {
  const fan = await transaction.query('DELETE FROM fans WHERE idol_id = $1 AND fan_id = $2', [
    to,
    from,
  ]);
  if (fan.rowCount) await addTotals(transaction, to, { fans: -1 });
  await removeRating(transaction, to, from);
}

async function removeRating(transaction: PoolClient, ratedId: string, raterId: string) {
  const { rows } = await transaction.query<Scores>(
    'DELETE FROM ratings WHERE rated_id = $1 AND rater_id = $2 RETURNING trusty, cool, sexy',
    [ratedId, raterId],
  );
  if (rows[0]) await addTotals(transaction, ratedId, { raters: -1, ...negative(rows[0]) });
}

async function addTotals(
  transaction: PoolClient,
  userId: string,
  change: Partial<Totals>,
): Promise<void> {
  const { fans = 0, raters = 0, trusty = 0, cool = 0, sexy = 0 } = change;
  // In two steps: the checks against negative totals would refuse a new row of negative changes
  // before ON CONFLICT found the existing one.
  await transaction.query(
    'INSERT INTO rating_totals (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
    [userId],
  );
  await transaction.query(
    `UPDATE rating_totals SET fans = fans + $2, raters = raters + $3, trusty = trusty + $4,
       cool = cool + $5, sexy = sexy + $6
     WHERE user_id = $1`,
    [userId, fans, raters, trusty, cool, sexy],
  );
}

function negative({ trusty, cool, sexy }: Scores): Scores {
  return { trusty: -trusty, cool: -cool, sexy: -sexy };
}

/** Both people locked, and their ids in order, as friendship_ends keeps them. */
async function lockBoth(transaction: PoolClient, a: string, b: string): Promise<[string, string]> {
  await lockPeople(transaction, a, b);
  return BigInt(a) < BigInt(b) ? [a, b] : [b, a];
}
