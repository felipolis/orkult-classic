import { Injectable, Logger } from '@nestjs/common';
import { Relation } from '@orkult/contracts/friends';
import { FEED_ITEMS_SHOWN, FEED_TRIES_PER_DAY, MAX_FEEDS } from '@orkult/contracts/people-rules';
import { Audience, type Feed, FeedDenial, type FeedItem } from '@orkult/contracts/profiles';
import { inTransaction, lockPeople, refuse } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { type AudienceName, audiences } from '../general/fields.js';
import { canSee } from '../viewing/audiences.js';
import { FeedFetcher } from './feed-fetcher.js';
import type { ReadFeed } from './feed-parser.js';
import { FeedProblem } from './feed-problem.js';

/** "uma vez lido, o item não some": kept, up to this many a feed [inferred]. */
const ITEMS_KEPT = 50;
/** The longest wait between two tries of a site that keeps failing [inferred]. */
const MOST_DAYS_APART = 7;

const DENIAL_OF: Record<FeedProblem['kind'], FeedDenial> = {
  invalid: FeedDenial.FEED_DENIAL_INVALID_URL,
  unreachable: FeedDenial.FEED_DENIAL_UNREACHABLE,
  noContent: FeedDenial.FEED_DENIAL_NO_CONTENT,
};

type FeedRow = { id: string; title: string; site: string };

/** Who sees the feeds may be friends, friends of friends or everyone; never "only me". */
export type FeedsAudience = Exclude<AudienceName, 'only me'>;
const DEFAULT_AUDIENCE: FeedsAudience = 'friends';

/**
 * Up to five feeds a person, as in July 2007: read when added, so a wrong address is told right
 * away, and about once a day after (FeedsReader). Items once read stay, as the Help says.
 */
@Injectable()
export class FeedsService {
  private readonly logger = new Logger(FeedsService.name);

  constructor(
    private readonly pool: Pool,
    private readonly fetcher: FeedFetcher,
  ) {}

  async add(userId: string, typed: string): Promise<Feed | FeedDenial> {
    let url: URL;
    try {
      url = this.fetcher.check(typed);
    } catch (error) {
      return denialOf(error);
    }
    // Asked before the fetch, so a full list costs no visit to anyone's site.
    const before = await this.mayAdd(this.pool, userId, url.href);
    if (before) return before;
    if (!(await this.tryToday(userId))) return FeedDenial.FEED_DENIAL_TOO_MANY_TRIES;

    let read: ReadFeed;
    try {
      read = await this.fetcher.read(url);
    } catch (error) {
      return denialOf(error);
    }

    return inTransaction(this.pool, async (transaction) => {
      // Two adds at once take turns, so the list never passes five.
      await lockProfile(transaction, userId, 'no profile to add a feed to');
      const now = await this.mayAdd(transaction, userId, url.href);
      if (now) return now;
      const { rows } = await transaction.query<FeedRow>(
        `INSERT INTO feeds (user_id, url, title, site, next_read_at)
         VALUES ($1, $2, $3, $4, now() + interval '1 day')
         RETURNING id::text, title, site`,
        [userId, url.href, read.title, read.site],
      );
      const feed = rows[0] as FeedRow;
      await keepItems(transaction, feed.id, read);
      return feed;
    });
  }

  async remove(userId: string, feedId: string): Promise<void> {
    await this.pool.query('DELETE FROM feeds WHERE id = $1 AND user_id = $2', [feedId, userId]);
  }

  async setAudience(userId: string, audience: FeedsAudience): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockProfile(transaction, userId, 'no profile to set the feeds audience of');
      await transaction.query(
        `INSERT INTO feed_settings (user_id, audience) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET audience = excluded.audience`,
        [userId, audience],
      );
    });
  }

  /** The feeds of a profile as someone with this relation sees them. */
  async view(
    ownerId: string,
    relation: Relation,
  ): Promise<{ feeds: Feed[]; ownFeedsAudience?: Audience }> {
    const audience = await this.audienceOf(ownerId);
    const own = relation === Relation.RELATION_SELF;
    if (!own && !canSee(relation, audience)) return { feeds: [] };
    const { rows } = await this.pool.query<FeedRow>(
      'SELECT id::text, title, site FROM feeds WHERE user_id = $1 ORDER BY id',
      [ownerId],
    );
    return { feeds: rows, ...(own ? { ownFeedsAudience: audiences[audience] } : {}) };
  }

  /** One feed and its newest items, when this relation may see the feeds. */
  async items(
    ownerId: string,
    feedId: string,
    relation: Relation,
  ): Promise<{ feed?: Feed; items: FeedItem[] }> {
    const audience = await this.audienceOf(ownerId);
    if (relation !== Relation.RELATION_SELF && !canSee(relation, audience)) return { items: [] };
    const { rows } = await this.pool.query<FeedRow>(
      'SELECT id::text, title, site FROM feeds WHERE id = $1 AND user_id = $2',
      [feedId, ownerId],
    );
    const feed = rows[0];
    if (!feed) return { items: [] };
    const items = await this.pool.query<{ title: string; link: string; publishedAt: Date | null }>(
      `SELECT title, link, published_at AS "publishedAt" FROM feed_items WHERE feed_id = $1
       ORDER BY published_at DESC NULLS LAST, read_at DESC LIMIT $2`,
      [feedId, FEED_ITEMS_SHOWN],
    );
    return {
      feed,
      items: items.rows.map(({ publishedAt, ...item }) => ({
        ...item,
        publishedAt: publishedAt ?? undefined,
      })),
    };
  }

  /**
   * Reads the feed that waits longest, if one is due. The feed is taken first, its next reading
   * moved a day ahead, so another copy of the service never reads it too; the site is visited
   * outside any transaction.
   */
  async readNext(): Promise<boolean> {
    const { rows } = await this.pool.query<{ id: string; url: string; failures: number }>(
      `UPDATE feeds SET next_read_at = now() + interval '1 day'
       WHERE id = (SELECT id FROM feeds WHERE next_read_at <= now()
                   ORDER BY next_read_at LIMIT 1 FOR UPDATE SKIP LOCKED)
       RETURNING id::text, url, failures`,
    );
    const due = rows[0];
    if (!due) return false;
    try {
      const read = await this.fetcher.read(new URL(due.url));
      await inTransaction(this.pool, async (transaction) => {
        // Held until the end: a feed removed meanwhile keeps nothing.
        const { rowCount } = await transaction.query('SELECT FROM feeds WHERE id = $1 FOR SHARE', [
          due.id,
        ]);
        if (!rowCount) return;
        await transaction.query(
          'UPDATE feeds SET title = $2, site = $3, failures = 0 WHERE id = $1',
          [due.id, read.title, read.site],
        );
        await keepItems(transaction, due.id, read);
      });
    } catch (error) {
      if (!(error instanceof FeedProblem)) throw error;
      // The site may come back; until then the items already read stay on the profile.
      this.logger.log(`Feed ${due.id} could not be read (${error.kind}), try ${due.failures + 1}`);
      // A site that keeps failing is tried less often: a day more after each failure, up to a week.
      await this.pool.query(
        `UPDATE feeds SET failures = failures + 1,
           next_read_at = now() + make_interval(days => least(failures + 1, ${MOST_DAYS_APART}))
         WHERE id = $1`,
        [due.id],
      );
    }
    return true;
  }

  private async mayAdd(
    client: Pool | PoolClient,
    userId: string,
    url: string,
  ): Promise<FeedDenial | undefined> {
    const { rows } = await client.query<{ count: number; same: boolean }>(
      `SELECT count(*)::int AS count, coalesce(bool_or(url = $2), false) AS same
       FROM feeds WHERE user_id = $1`,
      [userId, url],
    );
    const { count, same } = rows[0] as { count: number; same: boolean };
    if (same) return FeedDenial.FEED_DENIAL_ALREADY_ADDED;
    if (count >= MAX_FEEDS) return FeedDenial.FEED_DENIAL_TOO_MANY;
    return undefined;
  }

  /** Counts one try of today, unless the day's tries are used up. */
  private async tryToday(userId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `INSERT INTO feed_tries (user_id, day, tries) VALUES ($1, current_date, 1)
       ON CONFLICT (user_id, day) DO UPDATE SET tries = feed_tries.tries + 1
       WHERE feed_tries.tries < $2`,
      [userId, FEED_TRIES_PER_DAY],
    );
    return rowCount === 1;
  }

  private async audienceOf(userId: string): Promise<FeedsAudience> {
    const { rows } = await this.pool.query<{ audience: FeedsAudience }>(
      'SELECT audience FROM feed_settings WHERE user_id = $1',
      [userId],
    );
    return rows[0]?.audience ?? DEFAULT_AUDIENCE;
  }
}

function denialOf(error: unknown): FeedDenial {
  if (error instanceof FeedProblem) return DENIAL_OF[error.kind];
  throw error;
}

/** New items join the ones kept; past the limit, the oldest read go. */
async function keepItems(transaction: PoolClient, feedId: string, read: ReadFeed): Promise<void> {
  // A feed may repeat an item; one row each, or the insert would touch a row twice.
  const items = [...new Map(read.items.map((item) => [item.key, item])).values()];
  await transaction.query(
    `INSERT INTO feed_items (feed_id, key, title, link, published_at)
     SELECT $1, * FROM unnest($2::text[], $3::text[], $4::text[], $5::timestamptz[])
     ON CONFLICT (feed_id, key) DO UPDATE SET title = excluded.title, link = excluded.link,
       published_at = excluded.published_at`,
    [
      feedId,
      items.map(({ key }) => key),
      items.map(({ title }) => title),
      items.map(({ link }) => link),
      items.map(({ publishedAt }) => publishedAt),
    ],
  );
  await transaction.query(
    `DELETE FROM feed_items WHERE feed_id = $1 AND key NOT IN (
       SELECT key FROM feed_items WHERE feed_id = $1
       ORDER BY published_at DESC NULLS LAST, read_at DESC LIMIT $2)`,
    [feedId, ITEMS_KEPT],
  );
}

/** Everything about feeds of someone who left. */
export async function eraseFeeds(transaction: PoolClient, userId: string): Promise<void> {
  await transaction.query(
    `WITH feeds_gone AS (DELETE FROM feeds WHERE user_id = $1),
          settings_gone AS (DELETE FROM feed_settings WHERE user_id = $1)
     DELETE FROM feed_tries WHERE user_id = $1`,
    [userId],
  );
}

/** Holds the person until the transaction ends, so an erasing waits; with no profile, refuses. */
async function lockProfile(
  transaction: PoolClient,
  userId: string,
  refusal: string,
): Promise<void> {
  await lockPeople(transaction, userId);
  const { rowCount } = await transaction.query('SELECT FROM general WHERE user_id = $1', [userId]);
  if (!rowCount) refuse(refusal);
}
