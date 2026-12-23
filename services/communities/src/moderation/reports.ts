import { Injectable } from '@nestjs/common';
import { contentKey, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { type Content, ContentKind, Reason, Report } from '@orkult/contracts/reports';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { moderates, placeOf, readDenial } from '../communities/place.js';
import type { SectionKey } from '../communities/rows.js';
import { dropEvent } from '../community-events/community-events.service.js';
import { dropTopics } from '../forum/forum.service.js';
import { PhotoStore } from '../photos/photo-store.js';
import { dropPolls } from '../polls/polls.service.js';

type Evidence = { title: string; text: string; image?: Buffer };

/** What a community has that may be reported as spam. */
export type SpamKind =
  | ContentKind.CONTENT_KIND_TOPIC
  | ContentKind.CONTENT_KIND_POLL
  | ContentKind.CONTENT_KIND_COMMUNITY_EVENT;

type SpamRow = { communityId: string; authorId: string; title: string; text: string };

/** Where each kind is, how it reads in a report, and how it goes. */
const SPAM: Record<
  SpamKind,
  {
    section: SectionKey;
    query: string;
    drop: (transaction: PoolClient, id: string) => Promise<void>;
  }
> = {
  [ContentKind.CONTENT_KIND_TOPIC]: {
    section: 'forum',
    query: 'SELECT community_id, author_id, title, search_text AS text FROM topics WHERE id = $1',
    drop: (transaction, id) => dropTopics(transaction, [id]),
  },
  [ContentKind.CONTENT_KIND_POLL]: {
    section: 'polls',
    query: `SELECT community_id, author_id, question AS title,
              concat_ws(E'\\n', nullif(description, ''), (
                SELECT string_agg(text, E'\\n' ORDER BY position) FROM poll_options WHERE poll_id = id
              )) AS text
            FROM polls WHERE id = $1`,
    drop: (transaction, id) => dropPolls(transaction, [id]),
  },
  [ContentKind.CONTENT_KIND_COMMUNITY_EVENT]: {
    section: 'events',
    query: `SELECT community_id, author_id, title,
              concat_ws(E'\\n', nullif(place, ''), nullif(description, '')) AS text
            FROM community_events WHERE id = $1`,
    drop: dropEvent,
  },
};

/** "denunciar abuso" on a community, "denunciar spam" on what is in it: the reports to the staff. */
@Injectable()
export class Reports {
  constructor(
    private readonly pool: Pool,
    private readonly photos: PhotoStore,
  ) {}

  /** Anyone signed in sees a community's page, so anyone may report it. */
  async community(
    reporterId: string,
    communityId: string,
    reason: Reason,
    details: string,
  ): Promise<boolean> {
    const { rows } = await this.pool.query<{
      name: string;
      description: string;
      photo: string | null;
      ownerId: string | null;
    }>(
      `SELECT c.name, c.description, c.photo, m.user_id::text AS "ownerId" FROM communities c
       LEFT JOIN members m ON m.community_id = c.id AND m.role = 'owner'
       WHERE c.id = $1`,
      [communityId],
    );
    const community = rows[0];
    if (!community) return false;
    // Read before the transaction: the bucket may take a moment.
    const image = community.photo ? await this.photos.read(community.photo) : undefined;
    await inTransaction(this.pool, (transaction) =>
      send(
        transaction,
        reporterId,
        {
          kind: ContentKind.CONTENT_KIND_COMMUNITY,
          id: communityId,
          // A community whose owner left has nobody to answer for it.
          authorId: community.ownerId ?? '',
          placeId: '',
        },
        reason,
        details,
        { title: community.name, text: community.description, image },
      ),
    );
    return true;
  }

  /**
   * Anyone who sees it may report it, but for whoever wrote it. "The content is only automatically
   * deleted if an owner reports it" (Help 16609, 2008), or a moderator (Help 60503 and 82421); from
   * the others it stays until the staff decide.
   */
  async spam(
    reporterId: string,
    kind: SpamKind,
    ids: string[],
  ): Promise<{ reported: number; removed: number }> {
    const { section, query, drop } = SPAM[kind];
    const count = { reported: 0, removed: 0 };
    for (const id of new Set(ids)) {
      const done = await inTransaction(this.pool, async (transaction) => {
        const { rows } = await transaction.query<SpamRow>(
          `SELECT community_id::text AS "communityId", author_id::text AS "authorId", title, text
           FROM (${query} FOR UPDATE) AS found`,
          [id],
        );
        const found = rows[0];
        if (!found || found.authorId === reporterId) return undefined;
        const place = await placeOf(transaction, found.communityId, reporterId, true);
        if (!place || readDenial(place, section)) return undefined;
        await send(
          transaction,
          reporterId,
          { kind, id, authorId: found.authorId, placeId: found.communityId },
          Reason.REASON_SPAM,
          '',
          { title: found.title, text: found.text },
        );
        if (!moderates(place)) return 'reported';
        await drop(transaction, id);
        return 'removed';
      });
      if (done) count.reported += 1;
      if (done === 'removed') count.removed += 1;
    }
    return count;
  }
}

async function send(
  transaction: PoolClient,
  reporterId: string,
  content: Content,
  reason: Reason,
  details: string,
  { title, text, image }: Evidence,
): Promise<void> {
  const report: Report = {
    content,
    reporterId,
    reason,
    details,
    evidence: { title, text, image: image ?? Buffer.alloc(0), lines: [] },
    genuineProfileId: '',
  };
  await announce(transaction, {
    topic: REPORTS_TOPIC,
    key: contentKey(content.kind, content.id),
    payload: Report.encode(report).finish(),
  });
}
