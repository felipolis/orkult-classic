import {
  CommunityEvent,
  type CommunitySearchable,
  type TopicSearchable,
} from '@orkult/contracts/communities-events';
import { announce, inTransaction } from '@orkult/service-kit';
import type { Pool, PoolClient } from 'pg';

/** The first post kept for the search: enough for its words and the excerpt of a result. */
export const SEARCH_TEXT_LENGTH = 1_000;

type Event = NonNullable<CommunityEvent['event']>;

/** What happens to one community goes in order, its topics included: all are keyed by it. */
async function tell(transaction: PoolClient, communityId: string, event: Event): Promise<void> {
  await announce(transaction, {
    topic: 'communities',
    key: communityId,
    payload: CommunityEvent.encode({ event }).finish(),
  });
}

// Its topics are found only when anyone signed in may read its forum.
const TOPICS_SHOWN = `(c.content = 'everyone' AND c.forum <> 'off')`;

const COMMUNITY_SEARCHABLE = `
  c.id::text AS "communityId", c.search_version::text AS version, c.name, c.description,
  c.category, c.language, c.country, c.member_count AS "memberCount", c.unsafe`;

const TOPIC_SEARCHABLE = `
  t.id::text AS "topicId", t.community_id::text AS "communityId",
  t.search_version::text AS version, t.title, t.search_text AS text,
  t.post_count AS "postCount", t.last_post_at AS "lastPostAt", ${TOPICS_SHOWN} AS shown,
  c.unsafe`;

type Versioned<Row> = Omit<Row, 'version'> & { version: string };
type TopicRow = Omit<Versioned<TopicSearchable>, 'lastPostAt'> & { lastPostAt: Date };

const communityOf = (row: Versioned<CommunitySearchable>): CommunitySearchable => ({
  ...row,
  version: Number(row.version),
});
const topicOf = (row: TopicRow): TopicSearchable => ({
  ...row,
  version: Number(row.version),
  lastPostAt: row.lastPostAt.getTime(),
});

type CommunityRow = Versioned<CommunitySearchable> & { shown: boolean; wasShown: boolean | null };

/**
 * After a change of the community, in its transaction: a new version, told whole. When its topics
 * become, or stop being, findable, every topic is told again too, with a new version: a copy of
 * a topic told before, arriving late, then never undoes it.
 */
export async function announceCommunity(
  transaction: PoolClient,
  communityId: string,
): Promise<void> {
  const { rows } = await transaction.query<CommunityRow>(
    `UPDATE communities c SET search_version = nextval('search_versions'),
       announced_members = member_count, announced_topics_shown = ${TOPICS_SHOWN}
     WHERE id = $1
     RETURNING ${COMMUNITY_SEARCHABLE}, ${TOPICS_SHOWN} AS shown,
       old.announced_topics_shown AS "wasShown"`,
    [communityId],
  );
  const row = rows[0];
  if (!row) return;
  const { shown, wasShown, ...community } = row;
  await tell(transaction, communityId, { $case: 'community', value: communityOf(community) });
  if (wasShown !== null && wasShown !== shown) await announceAllTopics(transaction, communityId);
}

export async function announceAllTopics(
  transaction: PoolClient,
  communityId: string,
): Promise<void> {
  const { rows } = await transaction.query<TopicRow>(
    `UPDATE topics t SET search_version = nextval('search_versions')
     FROM communities c WHERE c.id = t.community_id AND t.community_id = $1
     RETURNING ${TOPIC_SEARCHABLE}`,
    [communityId],
  );
  for (const row of rows) {
    await tell(transaction, communityId, { $case: 'topic', value: topicOf(row) });
  }
}

export async function announceCommunityGone(
  transaction: PoolClient,
  communityId: string,
): Promise<void> {
  await tell(transaction, communityId, { $case: 'communityGone', value: { communityId } });
}

/**
 * After a change of these topics, in its transaction: each with a new version, told whole. Its
 * rows are held from then on, so a change of the community waits and tells them again after.
 */
export async function announceTopics(transaction: PoolClient, topicIds: string[]): Promise<void> {
  if (!topicIds.length) return;
  const { rows } = await transaction.query<TopicRow>(
    `UPDATE topics t SET search_version = nextval('search_versions')
     FROM communities c WHERE c.id = t.community_id AND t.id = ANY($1::uuid[])
     RETURNING ${TOPIC_SEARCHABLE}`,
    [topicIds],
  );
  for (const row of rows) {
    await tell(transaction, row.communityId, { $case: 'topic', value: topicOf(row) });
  }
}

export async function announceTopicsGone(
  transaction: PoolClient,
  topics: { topicId: string; communityId: string }[],
): Promise<void> {
  for (const topic of topics) {
    await tell(transaction, topic.communityId, { $case: 'topicGone', value: topic });
  }
}

/** A page of every community, in order of id, for building the search's index again. */
export async function listSearchableCommunities(
  pool: Pool,
  afterId: string | undefined,
  limit: number,
): Promise<CommunitySearchable[]> {
  const { rows } = await pool.query<Versioned<CommunitySearchable>>(
    `SELECT ${COMMUNITY_SEARCHABLE} FROM communities c WHERE c.id > $1 ORDER BY c.id LIMIT $2`,
    [afterId ?? '0', limit],
  );
  return rows.map(communityOf);
}

/** A page of every topic, in order of id. */
export async function listSearchableTopics(
  pool: Pool,
  afterId: string | undefined,
  limit: number,
): Promise<TopicSearchable[]> {
  const { rows } = await pool.query<TopicRow>(
    `SELECT ${TOPIC_SEARCHABLE} FROM topics t JOIN communities c ON c.id = t.community_id
     WHERE t.id > $1 ORDER BY t.id LIMIT $2`,
    [afterId ?? '00000000-0000-0000-0000-000000000000', limit],
  );
  return rows.map(topicOf);
}

/**
 * The counts of members changed since the search was last told, a batch at a time: joining and
 * leaving are too many to tell one by one, and the search only uses the count to rank.
 */
export async function announceCounts(pool: Pool, batch: number): Promise<number> {
  const { rows } = await pool.query<{ id: string }>(
    'SELECT id::text FROM communities WHERE member_count <> announced_members LIMIT $1',
    [batch],
  );
  for (const { id } of rows) {
    await inTransaction(pool, (transaction) => announceCommunity(transaction, id));
  }
  return rows.length;
}
