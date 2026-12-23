import { Injectable } from '@nestjs/common';
import type { FriendRequest } from '@orkult/contracts/friends';
import { contentKey, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { SPAM_DAYS } from '@orkult/contracts/people-rules';
import { type Content, ContentKind, Report } from '@orkult/contracts/reports';
import { spamReport } from '@orkult/contracts/spam-report';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { lockPeopleStillHere } from '../people/people.js';
import { RelationCache } from '../relation/relation-cache.js';
import { SEEN_BY_RECEIVER } from './requests.service.js';

/** The requests in someone's "spam" folder: reported to the staff, and answered by nobody. */
@Injectable()
export class ReportedRequestsService {
  constructor(
    private readonly pool: Pool,
    private readonly cache: RelationCache,
  ) {}

  /** The sender is not told: to them the request still waits. */
  async report(userId: string, fromId: string): Promise<boolean> {
    const reported = await inTransaction(this.pool, async (transaction) => {
      if (!(await lockPeopleStillHere(transaction, userId, fromId))) return false;
      const { rows } = await transaction.query<{ message: string }>(
        `UPDATE requests SET reported_at = now(), expires_at = now() + $3 * interval '1 day'
         WHERE from_id = $1 AND to_id = $2 AND expires_at > now() AND ${SEEN_BY_RECEIVER}
         RETURNING message`,
        [fromId, userId, SPAM_DAYS],
      );
      const request = rows[0];
      if (!request) return false;
      const kind = ContentKind.CONTENT_KIND_FRIEND_REQUEST;
      const id = `${fromId}:${userId}`;
      const report = spamReport({
        kind,
        id,
        authorId: fromId,
        reporterId: userId,
        text: request.message,
      });
      await announce(transaction, {
        topic: REPORTS_TOPIC,
        key: contentKey(kind, id),
        payload: Report.encode(report).finish(),
      });
      return true;
    });
    if (reported) await this.cache.changed(userId, fromId);
    return reported;
  }

  async list(userId: string): Promise<FriendRequest[]> {
    const { rows } = await this.pool.query<FriendRequest>(
      `SELECT from_id::text AS "fromUserId", message FROM requests
       WHERE to_id = $1 AND reported_at IS NOT NULL AND expires_at > now()
       ORDER BY reported_at DESC`,
      [userId],
    );
    return rows;
  }

  async delete(userId: string, fromIds: string[]): Promise<void> {
    const { rowCount } = await this.pool.query(
      `DELETE FROM requests
       WHERE to_id = $1 AND from_id = ANY($2::bigint[]) AND reported_at IS NOT NULL`,
      [userId, fromIds],
    );
    if (rowCount) await this.cache.changed(userId, ...fromIds);
  }

  /** The staff removed a request: it leaves the folder. One of the two may have left. */
  async removed({ id }: Content): Promise<void> {
    const [fromId, userId] = id.split(':');
    if (fromId && userId && /^\d+:\d+$/.test(id)) await this.delete(userId, [fromId]);
  }
}
