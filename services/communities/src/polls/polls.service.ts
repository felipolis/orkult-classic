import { randomUUIDv7 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ContentDenial,
  type Poll,
  type PollView,
  VoteOutcome,
} from '@orkult/contracts/communities';
import {
  MAX_OPTION_LENGTH,
  MAX_POLL_OPTIONS,
  MAX_QUESTION_LENGTH,
  MIN_POLL_OPTIONS,
  PER_PAGE,
} from '@orkult/contracts/community-rules';
import { Flood, inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { moderates, placeOf, readDenial, writeDenial } from '../communities/place.js';
import { WRITES } from '../forum/writes-limit.js';

type PollRow = {
  id: string;
  communityId: string;
  authorId: string;
  question: string;
  totalVotes: number;
  createdAt: Date;
  endsAt: Date | null;
};

const POLL_COLUMNS = `
  id::text, community_id::text AS "communityId", author_id::text AS "authorId", question,
  total_votes AS "totalVotes", created_at AS "createdAt", ends_at AS "endsAt"`;

const isOpen = ({ endsAt }: Pick<PollRow, 'endsAt'>) => !endsAt || endsAt.getTime() > Date.now();

/**
 * "enquetes" (since abr/2007): any member asks, every member votes once. A vote and the counts
 * it changes are written in one transaction, and the key of the votes refuses a second.
 */
@Injectable()
export class PollsService {
  constructor(
    private readonly pool: Pool,
    private readonly flood: Flood,
  ) {}

  /** The newest first [inferred]. */
  async list(
    communityId: string,
    viewerId: string,
    page: number,
    limit: number,
  ): Promise<{ polls: Poll[]; total: number } | ContentDenial> {
    const denial = readDenial(await placeOf(this.pool, communityId, viewerId), 'polls');
    if (denial) return denial;
    const size = limit || PER_PAGE;
    const [list, total] = await Promise.all([
      this.pool.query<PollRow>(
        `SELECT ${POLL_COLUMNS} FROM polls WHERE community_id = $1
         ORDER BY created_at DESC, id LIMIT $2 OFFSET $3`,
        [communityId, size, (page - 1) * size],
      ),
      this.pool.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM polls WHERE community_id = $1',
        [communityId],
      ),
    ]);
    return {
      polls: await this.withOptions(this.pool, list.rows, viewerId),
      total: total.rows[0]?.count ?? 0,
    };
  }

  async create(
    communityId: string,
    authorId: string,
    question: string,
    options: string[],
    endsAt: number | undefined,
  ): Promise<Poll | ContentDenial> {
    const asked = question.trim();
    const choices = options.map((option) => option.trim()).filter(Boolean);
    if (!asked || choices.length < MIN_POLL_OPTIONS) return ContentDenial.CONTENT_DENIAL_EMPTY;
    if (
      asked.length > MAX_QUESTION_LENGTH ||
      choices.length > MAX_POLL_OPTIONS ||
      choices.some((choice) => choice.length > MAX_OPTION_LENGTH)
    ) {
      return ContentDenial.CONTENT_DENIAL_TOO_LONG;
    }
    if (endsAt !== undefined && endsAt <= Date.now()) return ContentDenial.CONTENT_DENIAL_EMPTY;

    return inTransaction(this.pool, async (transaction) => {
      const denial = writeDenial(await placeOf(transaction, communityId, authorId, true), 'polls');
      if (denial) return denial;
      if (await this.flood.tooFast(WRITES, authorId)) return ContentDenial.CONTENT_DENIAL_TOO_FAST;
      const { rows } = await transaction.query<PollRow>(
        `INSERT INTO polls (id, community_id, author_id, question, ends_at)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${POLL_COLUMNS}`,
        [randomUUIDv7(), communityId, authorId, asked, endsAt ? new Date(endsAt) : null],
      );
      const poll = rows[0] as PollRow;
      await transaction.query(
        `INSERT INTO poll_options (poll_id, position, text)
         SELECT $1, ordinality - 1, text FROM unnest($2::text[]) WITH ORDINALITY AS t(text)`,
        [poll.id, choices],
      );
      const [created] = await this.withOptions(transaction, [poll], authorId);
      return created as Poll;
    });
  }

  async get(pollId: string, viewerId: string): Promise<PollView | ContentDenial> {
    const row = await this.pollRow(this.pool, pollId);
    if (!row) return ContentDenial.CONTENT_DENIAL_NOT_FOUND;
    const place = await placeOf(this.pool, row.communityId, viewerId);
    const denial = readDenial(place, 'polls');
    if (denial || !place) return denial ?? ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;
    const [poll] = await this.withOptions(this.pool, [row], viewerId);
    return {
      poll: poll as Poll,
      moderates: moderates(place),
      mayVote: !!place.role && isOpen(row) && poll?.voted === undefined,
    };
  }

  async vote(pollId: string, voterId: string, option: number): Promise<VoteOutcome> {
    return inTransaction(this.pool, async (transaction) => {
      // Held against a delete, which would take the vote's poll away midway.
      const row = await this.pollRow(transaction, pollId, 'FOR KEY SHARE');
      if (!row) return VoteOutcome.VOTE_OUTCOME_NOT_FOUND;
      const place = await placeOf(transaction, row.communityId, voterId, true);
      if (writeDenial(place, 'polls')) return VoteOutcome.VOTE_OUTCOME_NOT_MEMBER;
      if (!isOpen(row)) return VoteOutcome.VOTE_OUTCOME_CLOSED;
      const { rowCount: exists } = await transaction.query(
        'SELECT FROM poll_options WHERE poll_id = $1 AND position = $2',
        [pollId, option],
      );
      if (exists === 0) return VoteOutcome.VOTE_OUTCOME_NOT_FOUND;
      const { rowCount } = await transaction.query(
        `INSERT INTO poll_votes (poll_id, user_id, position) VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [pollId, voterId, option],
      );
      if (rowCount === 0) return VoteOutcome.VOTE_OUTCOME_ALREADY_VOTED;
      await countVotes(transaction, pollId, option, 1);
      return VoteOutcome.VOTE_OUTCOME_COUNTED;
    });
  }

  /** By its author, the owner or a moderator; its votes go with it. */
  async delete(pollId: string, viewerId: string): Promise<string | undefined> {
    return inTransaction(this.pool, async (transaction) => {
      const row = await this.pollRow(transaction, pollId, 'FOR UPDATE');
      if (!row) return undefined;
      if (row.authorId !== viewerId) {
        const place = await placeOf(transaction, row.communityId, viewerId);
        if (!place || !moderates(place)) return undefined;
      }
      await transaction.query('DELETE FROM polls WHERE id = $1', [pollId]);
      return row.communityId;
    });
  }

  private async pollRow(
    database: Pool | PoolClient,
    pollId: string,
    hold: '' | 'FOR UPDATE' | 'FOR KEY SHARE' = '',
  ): Promise<PollRow | undefined> {
    const { rows } = await database.query<PollRow>(
      `SELECT ${POLL_COLUMNS} FROM polls WHERE id = $1 ${hold}`,
      [pollId],
    );
    return rows[0];
  }

  private async withOptions(
    database: Pool | PoolClient,
    rows: PollRow[],
    viewerId: string,
  ): Promise<Poll[]> {
    const ids = rows.map(({ id }) => id);
    const [options, votes] = await Promise.all([
      database.query<{ pollId: string; text: string; votes: number }>(
        `SELECT poll_id::text AS "pollId", text, votes FROM poll_options
         WHERE poll_id = ANY($1::uuid[]) ORDER BY poll_id, position`,
        [ids],
      ),
      database.query<{ pollId: string; position: number }>(
        `SELECT poll_id::text AS "pollId", position FROM poll_votes
         WHERE poll_id = ANY($1::uuid[]) AND user_id = $2`,
        [ids, viewerId],
      ),
    ]);
    return rows.map((row) => ({
      id: row.id,
      communityId: row.communityId,
      authorId: row.authorId,
      question: row.question,
      options: options.rows
        .filter(({ pollId }) => pollId === row.id)
        .map(({ text, votes: count }) => ({ text, votes: count })),
      totalVotes: row.totalVotes,
      createdAt: row.createdAt.getTime(),
      endsAt: row.endsAt?.getTime(),
      voted: votes.rows.find(({ pollId }) => pollId === row.id)?.position,
    }));
  }
}

/** The option's count and the poll's total, together. */
export async function countVotes(
  transaction: PoolClient,
  pollId: string,
  option: number,
  change: 1 | -1,
): Promise<void> {
  await transaction.query(
    'UPDATE poll_options SET votes = votes + $3 WHERE poll_id = $1 AND position = $2',
    [pollId, option, change],
  );
  await transaction.query('UPDATE polls SET total_votes = total_votes + $2 WHERE id = $1', [
    pollId,
    change,
  ]);
}
