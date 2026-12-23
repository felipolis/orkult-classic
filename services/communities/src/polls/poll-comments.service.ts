import { randomUUIDv7 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ContentDenial, type ListPollCommentsResponse } from '@orkult/contracts/communities';
import { MAX_POLL_COMMENT_LENGTH, POLL_COMMENTS_PER_PAGE } from '@orkult/contracts/community-rules';
import { render } from '@orkult/formatting';
import { Flood, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { moderates, placeOf, readDenial, writeDenial } from '../communities/place.js';
import { WRITES } from '../forum/writes-limit.js';
import { pollRow } from './polls.service.js';

type CommentRow = {
  id: string;
  authorId: string;
  text: string;
  writtenAt: Date;
  /** Null when they did not vote, or keep their vote to themselves. */
  positions: number[] | null;
};

/**
 * "publicar novo comentário" under a poll: any member, even without voting. What someone voted is
 * told only here, and only when they left it visible to others (Help 60498 and 60499, 2008).
 */
@Injectable()
export class PollCommentsService {
  constructor(
    private readonly pool: Pool,
    private readonly flood: Flood,
  ) {}

  /** The newest first [inferred]. */
  async list(pollId: string, viewerId: string, page: number): Promise<ListPollCommentsResponse> {
    const poll = await pollRow(this.pool, pollId);
    const place = poll && (await placeOf(this.pool, poll.communityId, viewerId));
    if (!place || readDenial(place, 'polls')) return { comments: [], total: 0 };
    const [list, total] = await Promise.all([
      this.pool.query<CommentRow>(
        `SELECT c.id::text, c.author_id::text AS "authorId", c.text, c.written_at AS "writtenAt",
                v.positions
         FROM poll_comments c
         LEFT JOIN poll_votes v ON v.poll_id = c.poll_id AND v.user_id = c.author_id AND v.visible
         WHERE c.poll_id = $1 ORDER BY c.written_at DESC, c.id LIMIT $2 OFFSET $3`,
        [pollId, POLL_COMMENTS_PER_PAGE, (page - 1) * POLL_COMMENTS_PER_PAGE],
      ),
      this.pool.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM poll_comments WHERE poll_id = $1',
        [pollId],
      ),
    ]);
    const keeps = moderates(place);
    return {
      comments: list.rows.map(({ id, authorId, text, writtenAt, positions }) => ({
        id,
        authorId,
        html: render(text, false),
        writtenAt: writtenAt.getTime(),
        voted: positions ?? [],
        mayDelete: keeps || authorId === viewerId,
      })),
      total: total.rows[0]?.count ?? 0,
    };
  }

  /** The id of the comment, or why there is none. */
  async write(pollId: string, authorId: string, body: string): Promise<string | ContentDenial> {
    const text = body.trim();
    if (!text) return ContentDenial.CONTENT_DENIAL_EMPTY;
    if (text.length > MAX_POLL_COMMENT_LENGTH) return ContentDenial.CONTENT_DENIAL_TOO_LONG;
    return inTransaction(this.pool, async (transaction) => {
      const poll = await pollRow(transaction, pollId, 'FOR KEY SHARE');
      if (!poll) return ContentDenial.CONTENT_DENIAL_NOT_FOUND;
      const denial = writeDenial(
        await placeOf(transaction, poll.communityId, authorId, true),
        'polls',
      );
      if (denial) return denial;
      if (await this.flood.tooFast(WRITES, authorId)) return ContentDenial.CONTENT_DENIAL_TOO_FAST;
      const id = randomUUIDv7();
      await transaction.query(
        'INSERT INTO poll_comments (id, poll_id, author_id, text) VALUES ($1, $2, $3, $4)',
        [id, pollId, authorId, text],
      );
      return id;
    });
  }

  /** By whoever wrote it, the owner or a moderator. */
  async delete(pollId: string, commentId: string, viewerId: string): Promise<boolean> {
    const poll = await pollRow(this.pool, pollId);
    const place = poll && (await placeOf(this.pool, poll.communityId, viewerId));
    if (!place) return false;
    const { rowCount } = await this.pool.query(
      'DELETE FROM poll_comments WHERE id = $1 AND poll_id = $2 AND (author_id = $3 OR $4)',
      [commentId, pollId, viewerId, moderates(place)],
    );
    return rowCount === 1;
  }
}
