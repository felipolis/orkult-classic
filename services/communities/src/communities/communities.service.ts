import { Injectable } from '@nestjs/common';
import {
  type Card,
  type Community,
  DraftDenial,
  type GetCommunityResponse,
  type Membership,
  type Sections,
  Standing,
} from '@orkult/contracts/communities';
import {
  CREATED_PER_DAY,
  MAX_DESCRIPTION_LENGTH,
  MAX_DOMAIN_LENGTH,
  MAX_MEMBERSHIPS,
  MAX_NAME_LENGTH,
  MAX_NEWS_KEYWORDS_LENGTH,
  PER_PAGE,
} from '@orkult/contracts/community-rules';
import { inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { ProfilesClient } from '../clients/profiles.client.js';
import { dropTopics } from '../forum/forum.service.js';
import { isErased } from '../lifecycle/erased.js';
import { noteForCleanup } from '../lifecycle/notes.js';
import { dropPolls } from '../polls/polls.service.js';
import { roleOf } from '../roles/roles.service.js';
import {
  announceAllTopics,
  announceCommunity,
  announceCommunityGone,
} from '../search/searchable.js';
import { moderates, placeOf, seesContent, standingOf } from './place.js';
import {
  ACCESS_NAMES,
  type AccessName,
  CARD_COLUMNS,
  type CardRow,
  COMMUNITY_COLUMNS,
  CONTENT_NAMES,
  type CommunityRow,
  type ContentName,
  cardOf,
  communityOf,
  type Keepers,
  ROLE_OF,
  type RoleName,
  SECTION_NAMES,
  type SectionName,
} from './rows.js';

/** The form, as the controller checked it: category, language and country among the lists. */
type CheckedDraft = {
  name: string;
  description: string;
  category: string;
  language: string;
  country: string;
  access: keyof typeof ACCESS_NAMES;
  emailDomain: string;
  content: keyof typeof CONTENT_NAMES;
  sections: { [Key in keyof Sections]: keyof typeof SECTION_NAMES };
  news: boolean;
  newsKeywords: string;
  membersMessage: boolean;
  anonymousPosts: boolean;
  htmlFormatting: boolean;
};

type DraftRow = {
  name: string;
  description: string;
  category: string;
  language: string;
  country: string;
  access: AccessName;
  emailDomain: string;
  content: ContentName;
  forum: SectionName;
  polls: SectionName;
  events: SectionName;
  news: boolean;
  newsKeywords: string;
  membersMessage: boolean;
  anonymousPosts: boolean;
  htmlFormatting: boolean;
};

/** A domain such as "example.edu": labels of letters, digits and hyphens, and a dot at least. */
const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** The draft as it is kept, or why it may not be. */
function rowOf(draft: CheckedDraft): DraftRow | DraftDenial {
  const name = draft.name.trim();
  const description = draft.description.trim();
  if (!name) return DraftDenial.DRAFT_DENIAL_NO_NAME;
  if (!description) return DraftDenial.DRAFT_DENIAL_NO_DESCRIPTION;
  const newsKeywords = draft.newsKeywords.trim();
  if (
    name.length > MAX_NAME_LENGTH ||
    description.length > MAX_DESCRIPTION_LENGTH ||
    newsKeywords.length > MAX_NEWS_KEYWORDS_LENGTH
  ) {
    return DraftDenial.DRAFT_DENIAL_TOO_LONG;
  }
  const access = ACCESS_NAMES[draft.access];
  const emailDomain =
    access === 'validated' ? draft.emailDomain.trim().toLowerCase().replace(/^@/, '') : '';
  if (
    access === 'validated' &&
    (emailDomain.length > MAX_DOMAIN_LENGTH || !DOMAIN.test(emailDomain))
  ) {
    return DraftDenial.DRAFT_DENIAL_BAD_DOMAIN;
  }
  return {
    name,
    description,
    category: draft.category,
    language: draft.language,
    country: draft.country,
    access,
    emailDomain,
    content: CONTENT_NAMES[draft.content],
    forum: SECTION_NAMES[draft.sections.forum],
    polls: SECTION_NAMES[draft.sections.polls],
    events: SECTION_NAMES[draft.sections.events],
    news: draft.news,
    newsKeywords,
    membersMessage: draft.membersMessage,
    anonymousPosts: draft.anonymousPosts,
    htmlFormatting: draft.htmlFormatting,
  };
}

async function keepersOf(database: Pool | PoolClient, communityId: string): Promise<Keepers> {
  const { rows } = await database.query<{ userId: string; role: RoleName }>(
    `SELECT user_id::text AS "userId", role FROM members
     WHERE community_id = $1 AND role <> 'member'
     ORDER BY joined_at, user_id`,
    [communityId],
  );
  const those = (wanted: RoleName) =>
    rows.filter(({ role }) => role === wanted).map(({ userId }) => userId);
  return {
    ownerId: those('owner')[0],
    coOwnerIds: those('co-owner'),
    moderatorIds: those('moderator'),
  };
}

/** How many communities someone is in, or has asked to join. */
export async function membershipsOf(transaction: PoolClient, userId: string): Promise<number> {
  const { rows } = await transaction.query<{ count: number }>(
    `SELECT (SELECT count(*) FROM members WHERE user_id = $1)::int +
            (SELECT count(*) FROM join_requests WHERE user_id = $1)::int AS count`,
    [userId],
  );
  return rows[0]?.count ?? 0;
}

/** Creating, editing and showing communities, and the lists of them. */
@Injectable()
export class CommunitiesService {
  constructor(
    private readonly pool: Pool,
    private readonly profiles: ProfilesClient,
  ) {}

  async create(ownerId: string, draft: CheckedDraft): Promise<Community | DraftDenial> {
    const row = rowOf(draft);
    if (typeof row !== 'object') return row;
    if (!(await this.profiles.hasProfile(ownerId))) return DraftDenial.DRAFT_DENIAL_NO_PROFILE;

    return inTransaction(this.pool, async (transaction) => {
      // One person's creations wait for each other, so the day's count is exact.
      await lockPeople(transaction, ownerId);
      if (await isErased(transaction, ownerId)) return DraftDenial.DRAFT_DENIAL_NO_PROFILE;
      const { rows: today } = await transaction.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM communities
         WHERE created_by = $1 AND created_at > now() - interval '1 day'`,
        [ownerId],
      );
      if ((today[0]?.count ?? 0) >= CREATED_PER_DAY) return DraftDenial.DRAFT_DENIAL_TOO_FAST;
      if ((await membershipsOf(transaction, ownerId)) >= MAX_MEMBERSHIPS) {
        return DraftDenial.DRAFT_DENIAL_TOO_MANY_COMMUNITIES;
      }

      const { rows } = await transaction.query<CommunityRow>(
        `INSERT INTO communities (name, description, category, language, country, access,
           email_domain, content, forum, polls, events, news, members_message, news_keywords,
           anonymous_posts, html_formatting, member_count, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 1, $17)
         RETURNING ${COMMUNITY_COLUMNS}`,
        [...draftValues(row), ownerId],
      );
      const community = rows[0] as CommunityRow;
      await transaction.query(
        `INSERT INTO members (community_id, user_id, role) VALUES ($1, $2, 'owner')`,
        [community.id, ownerId],
      );
      await announceCommunity(transaction, community.id);
      return communityOf(community, { ownerId, coOwnerIds: [], moderatorIds: [] });
    });
  }

  async edit(
    ownerId: string,
    communityId: string,
    draft: CheckedDraft,
  ): Promise<Community | DraftDenial> {
    const row = rowOf(draft);
    if (typeof row !== 'object') return row;
    return inTransaction(this.pool, async (transaction) => {
      const { rows: before } = await transaction.query<
        Pick<CommunityRow, 'access' | 'emailDomain'>
      >(
        `SELECT access, email_domain AS "emailDomain" FROM communities WHERE id = $1
         FOR NO KEY UPDATE`,
        [communityId],
      );
      const { rows } = await transaction.query<CommunityRow>(
        `UPDATE communities SET name = $1, description = $2, category = $3, language = $4,
           country = $5, access = $6, email_domain = $7, content = $8, forum = $9, polls = $10,
           events = $11, news = $12, members_message = $13, news_keywords = $14,
           anonymous_posts = $15, html_formatting = $16
         WHERE id = $17 AND EXISTS (
           SELECT FROM members
           WHERE community_id = $17 AND user_id = $18 AND role IN ('owner', 'co-owner')
         )
         RETURNING ${COMMUNITY_COLUMNS}`,
        [...draftValues(row), communityId, ownerId],
      );
      const community = rows[0];
      if (!community) return DraftDenial.DRAFT_DENIAL_NOT_OWNER;
      // What waited for the old way in goes: requests when it is no longer moderated, links
      // when it is no longer validated for the same domain.
      if (community.access !== 'moderated') {
        await transaction.query('DELETE FROM join_requests WHERE community_id = $1', [communityId]);
      }
      if (community.access !== 'validated' || community.emailDomain !== before[0]?.emailDomain) {
        await transaction.query('DELETE FROM validations WHERE community_id = $1', [communityId]);
      }
      await announceCommunity(transaction, communityId);
      return communityOf(community, await keepersOf(transaction, communityId));
    });
  }

  /** Only the owner. */
  async delete(ownerId: string, communityId: string): Promise<boolean> {
    return inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ photo: string | null }>(
        'SELECT photo FROM communities WHERE id = $1 FOR UPDATE',
        [communityId],
      );
      const community = rows[0];
      // Read once the community is held: whoever just handed it over deletes nothing.
      if (!community || (await roleOf(transaction, communityId, ownerId)) !== 'owner') return false;
      await drop(transaction, communityId, community.photo);
      return true;
    });
  }

  /** The staff removed it: it goes as when its owner deletes it. Gone already is no error. */
  async removeByStaff(communityId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rows } = await transaction.query<{ photo: string | null }>(
        'SELECT photo FROM communities WHERE id = $1 FOR UPDATE',
        [communityId],
      );
      const community = rows[0];
      if (community) await drop(transaction, communityId, community.photo);
    });
  }

  /**
   * Marked unsafe by the staff, or no longer. The search is told of the community and of each of
   * its topics, which it hides along with it.
   */
  async mark(communityId: string, unsafe: boolean): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      const { rowCount } = await transaction.query(
        'UPDATE communities SET unsafe = $2 WHERE id = $1 AND unsafe <> $2',
        [communityId, unsafe],
      );
      if (!rowCount) return;
      await announceCommunity(transaction, communityId);
      await announceAllTopics(transaction, communityId);
    });
  }

  async get(communityId: string, viewerId: string | undefined): Promise<GetCommunityResponse> {
    const place = await placeOf(this.pool, communityId, viewerId);
    if (!place) {
      return {
        standing: Standing.STANDING_UNSPECIFIED,
        seesContent: false,
        waitingRequests: 0,
        offered: false,
      };
    }
    const [keepers, waiting, offered] = await Promise.all([
      keepersOf(this.pool, communityId),
      moderates(place)
        ? this.pool.query<{ count: number }>(
            'SELECT count(*)::int AS count FROM join_requests WHERE community_id = $1',
            [communityId],
          )
        : undefined,
      this.pool.query('SELECT FROM ownership_offers WHERE community_id = $1 AND to_id = $2', [
        communityId,
        viewerId ?? null,
      ]),
    ]);
    return {
      community: communityOf(place.community, keepers),
      standing: standingOf(place),
      seesContent: seesContent(place),
      waitingRequests: waiting?.rows[0]?.count ?? 0,
      offered: offered.rowCount === 1,
    };
  }

  async cards(communityIds: string[]): Promise<Card[]> {
    const { rows } = await this.pool.query<CardRow>(
      `SELECT ${CARD_COLUMNS} FROM communities c WHERE c.id = ANY($1::bigint[])`,
      [communityIds],
    );
    const byId = new Map(rows.map((row) => [row.id, cardOf(row)]));
    return communityIds.flatMap((id) => byId.get(id) ?? []);
  }

  /** By name, as the list of 2008 [inferred]; the same name by id, so pages never overlap. */
  async communitiesOf(
    userId: string,
    page: number,
  ): Promise<{ communities: Membership[]; total: number }> {
    const [list, total] = await Promise.all([
      this.pool.query<CardRow & { role: RoleName; waiting: number }>(
        `SELECT ${CARD_COLUMNS}, m.role,
           CASE WHEN m.role = 'member' THEN 0
             ELSE (SELECT count(*) FROM join_requests r WHERE r.community_id = c.id)::int END AS waiting
         FROM members m JOIN communities c ON c.id = m.community_id
         WHERE m.user_id = $1 ORDER BY lower(c.name), c.id LIMIT $2 OFFSET $3`,
        [userId, PER_PAGE, (page - 1) * PER_PAGE],
      ),
      this.pool.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM members WHERE user_id = $1',
        [userId],
      ),
    ]);
    return {
      communities: list.rows.map((row) => ({
        community: cardOf(row),
        role: ROLE_OF[row.role],
        waitingRequests: row.waiting,
      })),
      total: total.rows[0]?.count ?? 0,
    };
  }

  /** "comunidades em comum": both people's memberships, crossed by the index of each. */
  async common(
    userId: string,
    otherId: string,
    page: number,
  ): Promise<{ communities: Card[]; total: number }> {
    const shared = `FROM members a JOIN members b ON b.community_id = a.community_id AND b.user_id = $2
       JOIN communities c ON c.id = a.community_id WHERE a.user_id = $1`;
    const [list, total] = await Promise.all([
      this.pool.query<CardRow>(
        `SELECT ${CARD_COLUMNS} ${shared} ORDER BY lower(c.name), c.id LIMIT $3 OFFSET $4`,
        [userId, otherId, PER_PAGE, (page - 1) * PER_PAGE],
      ),
      this.pool.query<{ count: number }>(`SELECT count(*)::int AS count ${shared}`, [
        userId,
        otherId,
      ]),
    ]);
    return { communities: list.rows.map(cardOf), total: total.rows[0]?.count ?? 0 };
  }
}

function draftValues(row: DraftRow): unknown[] {
  return [
    row.name,
    row.description,
    row.category,
    row.language,
    row.country,
    row.access,
    row.emailDomain,
    row.content,
    row.forum,
    row.polls,
    row.events,
    row.news,
    row.membersMessage,
    row.newsKeywords,
    row.anonymousPosts,
    row.htmlFormatting,
  ];
}

/**
 * The rows go now, members included. Each topic goes as one deleted on its own would, the search
 * told of each; the topics' posts and the photo are written down for the cleanup.
 */
async function drop(
  transaction: PoolClient,
  communityId: string,
  photo: string | null,
): Promise<void> {
  const { rows: topics } = await transaction.query<{ id: string }>(
    'SELECT id::text FROM topics WHERE community_id = $1',
    [communityId],
  );
  await dropTopics(
    transaction,
    topics.map(({ id }) => id),
  );
  const { rows: polls } = await transaction.query<{ id: string }>(
    'SELECT id::text FROM polls WHERE community_id = $1',
    [communityId],
  );
  await dropPolls(
    transaction,
    polls.map(({ id }) => id),
  );
  if (photo) await noteForCleanup(transaction, 'photo', [photo]);
  await transaction.query('DELETE FROM communities WHERE id = $1', [communityId]);
  await announceCommunityGone(transaction, communityId);
}
