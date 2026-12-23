import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { MAX_RELATED } from '@orkult/contracts/community-rules';
import { inTransaction, type Repetition, repeat } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';

/** How often it looks for communities whose turn has come, and how long a turn lasts [inferred]. */
const EVERY_MS = 10 * 60 * 1_000;
const AGAIN_AFTER = '1 day';
/** The members looked at in each community, the newest: enough to tell what they are also in. */
const SAMPLE = 1_000;
/** One person in both says nothing yet [inferred]. */
const LEAST_IN_COMMON = 2;

/**
 * "Related communities are automatically created by checking what communities have the most
 * members in common, relative to their size" (Help 13644, 2008): the members two share, over the
 * square root of how many the other has, which puts neither the huge ones first nor the tiny.
 */
@Injectable()
export class RelatedFinder implements OnApplicationBootstrap, OnApplicationShutdown {
  private finding?: Repetition;

  constructor(private readonly pool: Pool) {}

  onApplicationBootstrap(): void {
    this.finding = repeat('Related communities', EVERY_MS, (stopping) => this.findAll(stopping));
  }

  /** One community after another, until none is due. */
  async findAll(stopping?: AbortSignal, againAfter = AGAIN_AFTER): Promise<void> {
    const started = new Date();
    while (!stopping?.aborted && (await this.findNext(started, againAfter))) {}
  }

  private async findNext(started: Date, againAfter: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ id: string }>(
        `SELECT id::text FROM communities
         WHERE related_at IS NULL OR related_at < $1::timestamptz - $2::interval
         ORDER BY related_at NULLS FIRST LIMIT 1 FOR NO KEY UPDATE SKIP LOCKED`,
        [started, againAfter],
      );
      const community = rows[0];
      if (!community) return false;
      await find(transaction, community.id);
      return true;
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.finding?.stop();
  }
}

/** What the owner added or removed stays as it is; the rest is worked out again. */
async function find(transaction: PoolClient, communityId: string): Promise<void> {
  await transaction.query(
    `DELETE FROM related_communities WHERE community_id = $1 AND choice = 'automatic'`,
    [communityId],
  );
  await transaction.query(
    `WITH sample AS (
       SELECT user_id FROM members WHERE community_id = $1 ORDER BY joined_at DESC LIMIT ${SAMPLE}
     ), shared AS (
       SELECT m.community_id AS id, count(*) AS members
       FROM sample JOIN members m USING (user_id)
       WHERE m.community_id <> $1
       GROUP BY m.community_id HAVING count(*) >= ${LEAST_IN_COMMON}
     )
     INSERT INTO related_communities (community_id, related_id, choice, position)
     SELECT $1, c.id, 'automatic', row_number() OVER closest
     FROM shared JOIN communities c USING (id)
     WINDOW closest AS (ORDER BY shared.members / sqrt(c.member_count) DESC, c.id)
     ORDER BY row_number() OVER closest LIMIT ${2 * MAX_RELATED}
     ON CONFLICT DO NOTHING`,
    [communityId],
  );
  await transaction.query('UPDATE communities SET related_at = now() WHERE id = $1', [communityId]);
}
