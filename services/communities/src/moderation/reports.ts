import { Injectable } from '@nestjs/common';
import { contentKey, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { type Content, ContentKind, Reason, Report } from '@orkult/contracts/reports';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { PhotoStore } from '../photos/photo-store.js';

type Evidence = { title: string; text: string; image?: Buffer };

/** "denunciar abuso" on a community and "denunciar spam" on a topic: the reports to the staff. */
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
    await this.send(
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
    );
    return true;
  }

  /**
   * Any member may report a topic as spam, not only the owner and the moderators; the topic stays
   * until the staff decide. Its own author may not.
   */
  async topic(reporterId: string, topicId: string): Promise<boolean> {
    const { rows } = await this.pool.query<{
      communityId: string;
      authorId: string;
      title: string;
      text: string;
    }>(
      `SELECT t.community_id::text AS "communityId", t.author_id::text AS "authorId", t.title,
              t.search_text AS text
       FROM topics t JOIN members m ON m.community_id = t.community_id AND m.user_id = $2
       WHERE t.id = $1`,
      [topicId, reporterId],
    );
    const topic = rows[0];
    if (!topic || topic.authorId === reporterId) return false;
    await this.send(
      reporterId,
      {
        kind: ContentKind.CONTENT_KIND_TOPIC,
        id: topicId,
        authorId: topic.authorId,
        placeId: topic.communityId,
      },
      Reason.REASON_SPAM,
      '',
      { title: topic.title, text: topic.text },
    );
    return true;
  }

  private async send(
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
    await inTransaction(this.pool, (transaction) =>
      announce(transaction, {
        topic: REPORTS_TOPIC,
        key: contentKey(content.kind, content.id),
        payload: Report.encode(report).finish(),
      }),
    );
  }
}
