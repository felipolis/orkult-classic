import { randomUUIDv7 } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import {
  ContentDenial,
  type Post,
  type Topic,
  type TopicWithPosts,
} from '@orkult/contracts/communities';
import {
  MAX_POST_LENGTH,
  MAX_TOPIC_TITLE_LENGTH,
  POSTS_PER_PAGE,
  TOPICS_PER_PAGE,
} from '@orkult/contracts/community-rules';
import { plainText, render } from '@orkult/formatting';
import { Flood, inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { moderates, type Place, placeOf, readDenial, writeDenial } from '../communities/place.js';
import { noteForCleanup } from '../lifecycle/notes.js';
import { announceTopics, announceTopicsGone, SEARCH_TEXT_LENGTH } from '../search/searchable.js';
import { correctLastPost } from './last-post.js';
import { type Cursor, type PostRef, PostStore, writtenAt } from './post-store.js';
import { WRITES } from './writes-limit.js';

type TopicRow = {
  id: string;
  communityId: string;
  authorId: string;
  title: string;
  firstPostId: string;
  postCount: number;
  createdAt: Date;
  lastPostAt: Date;
  /** Null once they left Orkult. */
  lastAuthorId: string | null;
  anonymous: boolean;
  lastAnonymous: boolean;
};

const TOPIC_COLUMNS = `
  id::text, community_id::text AS "communityId", author_id::text AS "authorId", title,
  first_post_id::text AS "firstPostId", post_count AS "postCount", created_at AS "createdAt",
  last_post_at AS "lastPostAt", last_author_id::text AS "lastAuthorId",
  anonymous, last_anonymous AS "lastAnonymous"`;

/** As anyone sees it: whoever posted without a name is told to nobody. */
function topicOf(row: TopicRow): Topic {
  return {
    id: row.id,
    communityId: row.communityId,
    title: row.title,
    authorId: row.anonymous ? '' : row.authorId,
    postCount: row.postCount,
    createdAt: row.createdAt.getTime(),
    lastPostAt: row.lastPostAt.getTime(),
    lastAuthorId: row.lastAnonymous ? '' : (row.lastAuthorId ?? ''),
    lastAnonymous: row.lastAnonymous,
  };
}

/** A post's own text: whatever surrounds it is not part of it. */
function bodyOf(text: string): string | ContentDenial {
  const body = text.trim();
  if (!body) return ContentDenial.CONTENT_DENIAL_EMPTY;
  if (body.length > MAX_POST_LENGTH) return ContentDenial.CONTENT_DENIAL_TOO_LONG;
  return body;
}

/**
 * The forum. A topic and its counts are in Postgres, its posts in Cassandra. A post is counted
 * first, with a note that it is on its way, then written, then the note goes: a post that never
 * got there is uncounted by the cleanup. Taking a post away is the other way round: uncounted with
 * a note of cleanup, then removed, then the note goes.
 */
@Injectable()
export class ForumService {
  private readonly logger = new Logger(ForumService.name);

  constructor(
    private readonly pool: Pool,
    private readonly posts: PostStore,
    private readonly flood: Flood,
  ) {}

  async topics(
    communityId: string,
    viewerId: string,
    page: number,
    limit: number,
  ): Promise<{ topics: Topic[]; total: number } | ContentDenial> {
    const denial = readDenial(await placeOf(this.pool, communityId, viewerId), 'forum');
    if (denial) return denial;
    const size = limit || TOPICS_PER_PAGE;
    const [list, total] = await Promise.all([
      this.pool.query<TopicRow>(
        `SELECT ${TOPIC_COLUMNS} FROM topics WHERE community_id = $1
         ORDER BY last_post_at DESC, id LIMIT $2 OFFSET $3`,
        [communityId, size, (page - 1) * size],
      ),
      this.pool.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM topics WHERE community_id = $1',
        [communityId],
      ),
    ]);
    return { topics: list.rows.map(topicOf), total: total.rows[0]?.count ?? 0 };
  }

  async create(
    communityId: string,
    authorId: string,
    title: string,
    text: string,
    anonymous: boolean,
  ): Promise<Topic | ContentDenial> {
    const heading = title.trim();
    const body = bodyOf(text);
    if (!heading) return ContentDenial.CONTENT_DENIAL_EMPTY;
    if (heading.length > MAX_TOPIC_TITLE_LENGTH) return ContentDenial.CONTENT_DENIAL_TOO_LONG;
    if (typeof body !== 'string') return body;

    const topicId = randomUUIDv7();
    const postId = randomUUIDv7();
    const created = await inTransaction(this.pool, async (transaction) => {
      // Held, so a change of who may find its topics waits for this one, and tells it again.
      await transaction.query('SELECT FROM communities WHERE id = $1 FOR SHARE', [communityId]);
      const place = await placeOf(transaction, communityId, authorId, true);
      const denial = writeDenial(place, 'forum') ?? nameDenial(place, anonymous);
      if (denial) return denial;
      if (await this.flood.tooFast(WRITES, authorId)) return ContentDenial.CONTENT_DENIAL_TOO_FAST;
      await onItsWay(transaction, postId, topicId, authorId);
      const { rows } = await transaction.query<TopicRow>(
        `INSERT INTO topics (id, community_id, author_id, title, first_post_id, post_count,
           created_at, last_post_at, last_author_id, search_text, anonymous, last_anonymous,
           has_anonymous)
         VALUES ($1, $2, $3, $4, $5, 1, $6, $6, $3, $7, $8, $8, $8) RETURNING ${TOPIC_COLUMNS}`,
        [
          topicId,
          communityId,
          authorId,
          heading,
          postId,
          new Date(writtenAt(postId)),
          plainText(body, place?.community.htmlFormatting === true).slice(0, SEARCH_TEXT_LENGTH),
          anonymous,
        ],
      );
      await announceTopics(transaction, [topicId]);
      return topicOf(rows[0] as TopicRow);
    });
    if (typeof created !== 'object') return created;
    await this.arrive({ topicId, postId, authorId }, body, anonymous);
    return created;
  }

  async topic(
    topicId: string,
    viewerId: string,
    cursor: Cursor,
  ): Promise<TopicWithPosts | ContentDenial> {
    const row = await this.topicRow(this.pool, topicId);
    if (!row) return ContentDenial.CONTENT_DENIAL_NOT_FOUND;
    const place = await placeOf(this.pool, row.communityId, viewerId);
    const denial = readDenial(place, 'forum');
    if (denial || !place) return denial ?? ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;

    let page = await this.posts.page(topicId, cursor, POSTS_PER_PAGE);
    // Past the end, as when the posts after it were taken away: the last page instead.
    if (!page.posts.length && cursor.$case === 'after') {
      page = await this.posts.page(topicId, { $case: 'last' }, POSTS_PER_PAGE);
    }
    if (!page.posts.length && cursor.$case === 'before') {
      page = await this.posts.page(topicId, { $case: 'first' }, POSTS_PER_PAGE);
    }
    const keeps = moderates(place);
    return {
      topic: topicOf(row),
      posts: page.posts.map(({ id, authorId, anonymous, text, writtenAt }) => {
        const first = id === row.firstPostId;
        return {
          id,
          authorId: anonymous ? '' : authorId,
          html: render(text, place.community.htmlFormatting),
          writtenAt,
          first,
          mayDelete: !first && (keeps || authorId === viewerId),
        };
      }),
      moreBefore: page.moreBefore,
      moreAfter: page.moreAfter,
      mayReply: writeDenial(place, 'forum') === undefined,
      mayDelete: keeps || row.authorId === viewerId,
    };
  }

  async reply(
    topicId: string,
    authorId: string,
    text: string,
    anonymous: boolean,
  ): Promise<Post | ContentDenial> {
    const body = bodyOf(text);
    if (typeof body !== 'string') return body;
    const postId = randomUUIDv7();
    const counted = await inTransaction(this.pool, async (transaction) => {
      const row = await this.topicRow(transaction, topicId, true);
      if (!row) return ContentDenial.CONTENT_DENIAL_NOT_FOUND;
      const place = await placeOf(transaction, row.communityId, authorId, true);
      const denial = writeDenial(place, 'forum') ?? nameDenial(place, anonymous);
      if (denial || !place) return denial ?? ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;
      if (await this.flood.tooFast(WRITES, authorId)) return ContentDenial.CONTENT_DENIAL_TOO_FAST;
      await onItsWay(transaction, postId, topicId, authorId);
      await transaction.query(
        `UPDATE topics SET post_count = post_count + 1, last_post_at = $2, last_author_id = $3,
           last_anonymous = $4, has_anonymous = has_anonymous OR $4
         WHERE id = $1`,
        [topicId, new Date(writtenAt(postId)), authorId, anonymous],
      );
      await announceTopics(transaction, [topicId]);
      return { html: render(body, place.community.htmlFormatting) };
    });
    if (typeof counted !== 'object') return counted;
    await this.arrive({ topicId, postId, authorId }, body, anonymous);
    return {
      id: postId,
      authorId: anonymous ? '' : authorId,
      html: counted.html,
      writtenAt: writtenAt(postId),
      first: false,
      mayDelete: true,
    };
  }

  /** By its author, the owner or a moderator. The first post goes only with the whole topic. */
  async deletePost(topicId: string, postId: string, viewerId: string): Promise<boolean> {
    const authorId = await this.posts.authorOf(topicId, postId);
    if (!authorId) return false;
    const taken = await inTransaction(this.pool, async (transaction) => {
      const row = await this.topicRow(transaction, topicId, true);
      if (!row || row.firstPostId === postId) return false;
      if (authorId !== viewerId) {
        const place = await placeOf(transaction, row.communityId, viewerId, true);
        if (!place || !moderates(place)) return false;
      }
      const post = { topicId, postId, authorId };
      return (await this.uncount(transaction, [post])).length === 1;
    });
    if (taken) await this.cleanUp([{ topicId, postId, authorId }]);
    return taken;
  }

  /** By whoever started it, the owner or a moderator. Its posts go with the cleanup. */
  async deleteTopic(topicId: string, viewerId: string): Promise<string | undefined> {
    return inTransaction(this.pool, async (transaction) => {
      const row = await this.topicRow(transaction, topicId, true);
      if (!row) return undefined;
      if (row.authorId !== viewerId) {
        const place = await placeOf(transaction, row.communityId, viewerId, true);
        if (!place || !moderates(place)) return undefined;
      }
      await dropTopics(transaction, [topicId]);
      return row.communityId;
    });
  }

  /** The staff removed it: it goes as when its author deletes it. Gone already is no error. */
  async removeByStaff(topicId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      if (await this.topicRow(transaction, topicId, true)) await dropTopics(transaction, [topicId]);
    });
  }

  /**
   * Everything a person wrote in topics of others, for an erase: uncounted and noted, a batch at
   * a time, then taken away.
   */
  async removeAllBy(authorId: string): Promise<void> {
    for await (const batch of this.posts.by(authorId)) await this.takeAway(batch);
  }

  /** Posts found one way or another: uncounted together, then taken away. */
  async takeAway(posts: PostRef[]): Promise<void> {
    if (!posts.length) return;
    const taken = await inTransaction(this.pool, (transaction) => this.uncount(transaction, posts));
    await this.cleanUp(taken);
  }

  /** Crosses out each post's note once Cassandra no longer has it; what fails waits for the cleanup. */
  async cleanUp(posts: PostRef[]): Promise<void> {
    for (const post of posts) {
      try {
        await this.posts.remove(post);
        await this.pool.query(`DELETE FROM cleanups WHERE kind = 'post' AND target = $1`, [
          postTarget(post),
        ]);
      } catch (error) {
        this.logger.warn(`A post waits for the cleanup: ${error}`);
      }
    }
  }

  /**
   * Notes each post for the cleanup and uncounts it in its topic, if it still is one. A post
   * noted already, or no longer in Cassandra, was uncounted before: twice at once, only one
   * counts. The note comes first and is crossed out only after Cassandra lets go of the post, so
   * one of the two is always there to see.
   */
  private async uncount(transaction: PoolClient, posts: PostRef[]): Promise<PostRef[]> {
    if (!posts.length) return [];
    // The topics first, in order, as whoever deletes one post does: nobody waits in a ring.
    await transaction.query(
      'SELECT FROM topics WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [[...new Set(posts.map(({ topicId }) => topicId))]],
    );
    const noted: PostRef[] = [];
    for (const target of await noteForCleanup(transaction, 'post', posts.map(postTarget))) {
      const post = postOfTarget(target);
      if (await this.posts.authorOf(post.topicId, post.postId)) {
        noted.push(post);
      } else {
        await transaction.query(`DELETE FROM cleanups WHERE kind = 'post' AND target = $1`, [
          target,
        ]);
      }
    }
    const perTopic = Map.groupBy(noted, ({ topicId }) => topicId);
    const left: string[] = [];
    const empty: string[] = [];
    for (const [topicId, going] of perTopic) {
      const ids = going.map(({ postId }) => postId);
      // Without its first post, what the search read of it goes too.
      const { rows } = await transaction.query<{ empty: boolean }>(
        `UPDATE topics SET post_count = greatest(post_count - $2, 0),
           search_text = CASE WHEN first_post_id = ANY($3::uuid[]) THEN '' ELSE search_text END
         WHERE id = $1 RETURNING post_count = 0 AS empty`,
        [topicId, ids.length, ids],
      );
      if (!rows[0]) continue;
      (rows[0].empty ? empty : left).push(topicId);
      if (!rows[0].empty) await correctLastPost(transaction, this.posts, topicId, ids);
    }
    await announceTopics(transaction, left);
    // Nothing left to read in it.
    await dropTopics(transaction, empty);
    return noted;
  }

  /** Cassandra has the post: the note that it was on its way goes. */
  private async arrive(post: PostRef, body: string, anonymous: boolean): Promise<void> {
    await this.posts.write(post, body, anonymous);
    await this.pool.query('DELETE FROM writing_posts WHERE post_id = $1', [post.postId]);
  }

  private async topicRow(
    database: Pool | PoolClient,
    topicId: string,
    hold = false,
  ): Promise<TopicRow | undefined> {
    const { rows } = await database.query<TopicRow>(
      `SELECT ${TOPIC_COLUMNS} FROM topics WHERE id = $1 ${hold ? 'FOR UPDATE' : ''}`,
      [topicId],
    );
    return rows[0];
  }
}

/** Without a name only where the owner lets it (Help 11719, 2008). */
function nameDenial(place: Place | undefined, anonymous: boolean): ContentDenial | undefined {
  return anonymous && !place?.community.anonymousPosts
    ? ContentDenial.CONTENT_DENIAL_NOT_ANONYMOUS
    : undefined;
}

export function postTarget({ topicId, postId, authorId }: PostRef): string {
  return `${topicId}/${postId}/${authorId}`;
}

export function postOfTarget(target: string): PostRef {
  const [topicId = '', postId = '', authorId = ''] = target.split('/');
  return { topicId, postId, authorId };
}

async function onItsWay(
  transaction: PoolClient,
  postId: string,
  topicId: string,
  authorId: string,
): Promise<void> {
  await transaction.query(
    'INSERT INTO writing_posts (post_id, topic_id, author_id) VALUES ($1, $2, $3)',
    [postId, topicId, authorId],
  );
}

/** Topics go now; their posts with the cleanup, noted in the same transaction. */
export async function dropTopics(transaction: PoolClient, topicIds: string[]): Promise<void> {
  if (!topicIds.length) return;
  await noteForCleanup(transaction, 'topic', topicIds);
  const { rows } = await transaction.query<{ topicId: string; communityId: string }>(
    `DELETE FROM topics WHERE id = ANY($1::uuid[])
     RETURNING id::text AS "topicId", community_id::text AS "communityId"`,
    [topicIds],
  );
  await announceTopicsGone(transaction, rows);
}
