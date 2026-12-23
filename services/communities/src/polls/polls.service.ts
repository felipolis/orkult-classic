import { randomUUID, randomUUIDv7 } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ContentDenial,
  type Poll,
  type PollView,
  VoteOutcome,
} from '@orkult/contracts/communities';
import {
  MAX_OPTION_LENGTH,
  MAX_POLL_DESCRIPTION_LENGTH,
  MAX_POLL_IMAGE_BYTES,
  MAX_POLL_OPTIONS,
  MAX_QUESTION_LENGTH,
  MIN_POLL_OPTIONS,
  PER_PAGE,
} from '@orkult/contracts/community-rules';
import { render } from '@orkult/formatting';
import { type PhotoSizes, resize } from '@orkult/public-photos';
import { Flood, inTransaction, lockPeople } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { moderates, type Place, placeOf, readDenial, writeDenial } from '../communities/place.js';
import { photoOf } from '../communities/rows.js';
import { WRITES } from '../forum/writes-limit.js';
import { isErased } from '../lifecycle/erased.js';
import { noteForCleanup } from '../lifecycle/notes.js';
import { PhotoStore } from '../photos/photo-store.js';

type PollRow = {
  id: string;
  communityId: string;
  authorId: string;
  question: string;
  description: string;
  multiple: boolean;
  openToAll: boolean;
  totalVotes: number;
  createdAt: Date;
  endsAt: Date | null;
};

const POLL_COLUMNS = `
  id::text, community_id::text AS "communityId", author_id::text AS "authorId", question,
  description, multiple, open_to_all AS "openToAll", total_votes AS "totalVotes",
  created_at AS "createdAt", ends_at AS "endsAt"`;

/** The form of "nova enquete" (Help 60493, 2008). */
type PollDraft = {
  question: string;
  description: string;
  options: { text: string; image: Uint8Array }[];
  endsAt?: number;
  multiple: boolean;
  openToAll: boolean;
};

type Choice = { text: string; image?: { id: string; sizes: PhotoSizes } };

const isOpen = ({ endsAt }: Pick<PollRow, 'endsAt'>) => !endsAt || endsAt.getTime() > Date.now();

/** Members; and, when the poll is open to all, whoever sees it and was not banned (Help 60495). */
const isVoter = ({ openToAll }: PollRow, place: Place) =>
  place.role !== undefined || (openToAll && !place.banned);

/**
 * "enquetes" (since abr/2007): any member asks, and each person votes once, for one answer or,
 * where the poll lets them, for several. A vote and the counts it changes are written in one
 * transaction, and the key of the votes refuses a second. Nobody edits a poll (Help 60502).
 */
@Injectable()
export class PollsService {
  constructor(
    private readonly pool: Pool,
    private readonly flood: Flood,
    private readonly photos: PhotoStore,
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

  /**
   * The images are written down for the cleanup before they are stored, so a failure halfway
   * never leaves one in the bucket for good; the poll that shows them crosses them out.
   */
  async create(
    communityId: string,
    authorId: string,
    draft: PollDraft,
  ): Promise<Poll | ContentDenial> {
    const question = draft.question.trim();
    const description = draft.description.trim();
    const typed = draft.options
      .map(({ text, image }) => ({ text: text.trim(), image }))
      .filter(({ text }) => text);
    if (!question || typed.length < MIN_POLL_OPTIONS) return ContentDenial.CONTENT_DENIAL_EMPTY;
    if (
      question.length > MAX_QUESTION_LENGTH ||
      description.length > MAX_POLL_DESCRIPTION_LENGTH ||
      typed.length > MAX_POLL_OPTIONS ||
      typed.some(({ text }) => text.length > MAX_OPTION_LENGTH)
    ) {
      return ContentDenial.CONTENT_DENIAL_TOO_LONG;
    }
    if (draft.endsAt !== undefined && draft.endsAt <= Date.now()) {
      return ContentDenial.CONTENT_DENIAL_EMPTY;
    }
    // Before any image is opened: only a member makes the service work.
    const denial = writeDenial(await placeOf(this.pool, communityId, authorId), 'polls');
    if (denial) return denial;
    if (await this.flood.tooFast(WRITES, authorId)) return ContentDenial.CONTENT_DENIAL_TOO_FAST;

    const choices: Choice[] = [];
    for (const { text, image } of typed) {
      if (!image.length) {
        choices.push({ text });
        continue;
      }
      const sizes =
        image.length <= MAX_POLL_IMAGE_BYTES ? await resize(Buffer.from(image)) : undefined;
      if (!sizes) return ContentDenial.CONTENT_DENIAL_BAD_IMAGE;
      choices.push({ text, image: { id: randomUUID(), sizes } });
    }
    const images = choices.flatMap(({ image }) => image ?? []);
    await inTransaction(this.pool, (transaction) =>
      noteForCleanup(
        transaction,
        'photo',
        images.map(({ id }) => id),
      ),
    );
    await Promise.all(images.map(({ id, sizes }) => this.photos.put(id, sizes)));

    return inTransaction(this.pool, async (transaction) => {
      const late = writeDenial(await placeOf(transaction, communityId, authorId, true), 'polls');
      if (late) return late;
      const { rows } = await transaction.query<PollRow>(
        `INSERT INTO polls (id, community_id, author_id, question, description, multiple,
           open_to_all, ends_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${POLL_COLUMNS}`,
        [
          randomUUIDv7(),
          communityId,
          authorId,
          question,
          description,
          draft.multiple,
          draft.openToAll,
          draft.endsAt === undefined ? null : new Date(draft.endsAt),
        ],
      );
      const poll = rows[0] as PollRow;
      await transaction.query(
        `INSERT INTO poll_options (poll_id, position, text, image)
         SELECT $1, ordinality - 1, text, image
         FROM unnest($2::text[], $3::uuid[]) WITH ORDINALITY AS t (text, image)`,
        [poll.id, choices.map(({ text }) => text), choices.map(({ image }) => image?.id ?? null)],
      );
      await transaction.query(`DELETE FROM cleanups WHERE kind = 'photo' AND target = ANY($1)`, [
        images.map(({ id }) => id),
      ]);
      const [created] = await this.withOptions(transaction, [poll], authorId);
      return created as Poll;
    });
  }

  async get(pollId: string, viewerId: string): Promise<PollView | ContentDenial> {
    const row = await pollRow(this.pool, pollId);
    if (!row) return ContentDenial.CONTENT_DENIAL_NOT_FOUND;
    const place = await placeOf(this.pool, row.communityId, viewerId);
    const denial = readDenial(place, 'polls');
    if (denial || !place) return denial ?? ContentDenial.CONTENT_DENIAL_NO_COMMUNITY;
    const [poll] = await this.withOptions(this.pool, [row], viewerId);
    return {
      poll: poll as Poll,
      moderates: moderates(place),
      mayVote: isVoter(row, place) && isOpen(row) && !poll?.voted.length,
      mayComment: place.role !== undefined,
    };
  }

  async vote(
    pollId: string,
    voterId: string,
    options: number[],
    visible: boolean,
  ): Promise<VoteOutcome> {
    return inTransaction(this.pool, async (transaction) => {
      // Someone who is not a member is held by nothing else while they leave Orkult.
      await lockPeople(transaction, voterId);
      // Held against a delete, which would take the vote's poll away midway.
      const row = await pollRow(transaction, pollId, 'FOR KEY SHARE');
      if (!row) return VoteOutcome.VOTE_OUTCOME_NOT_FOUND;
      const place = await placeOf(transaction, row.communityId, voterId, true);
      if (!place || readDenial(place, 'polls') || !isVoter(row, place)) {
        return VoteOutcome.VOTE_OUTCOME_NOT_MEMBER;
      }
      if (await isErased(transaction, voterId)) return VoteOutcome.VOTE_OUTCOME_NOT_MEMBER;
      if (!isOpen(row)) return VoteOutcome.VOTE_OUTCOME_CLOSED;
      const chosen = [...new Set(options)].sort((one, other) => one - other);
      const { rowCount: exist } = await transaction.query(
        'SELECT FROM poll_options WHERE poll_id = $1 AND position = ANY($2::smallint[])',
        [pollId, chosen],
      );
      if (!chosen.length || exist !== chosen.length || (chosen.length > 1 && !row.multiple)) {
        return VoteOutcome.VOTE_OUTCOME_NOT_FOUND;
      }
      const { rowCount } = await transaction.query(
        `INSERT INTO poll_votes (poll_id, user_id, positions, visible) VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING`,
        [pollId, voterId, chosen, visible],
      );
      if (rowCount === 0) return VoteOutcome.VOTE_OUTCOME_ALREADY_VOTED;
      await countVotes(transaction, pollId, chosen, 1);
      return VoteOutcome.VOTE_OUTCOME_COUNTED;
    });
  }

  /** By its author, the owner or a moderator; its votes and comments go with it. */
  async delete(pollId: string, viewerId: string): Promise<string | undefined> {
    return inTransaction(this.pool, async (transaction) => {
      const row = await pollRow(transaction, pollId, 'FOR UPDATE');
      if (!row) return undefined;
      if (row.authorId !== viewerId) {
        const place = await placeOf(transaction, row.communityId, viewerId, true);
        if (!place || !moderates(place)) return undefined;
      }
      await dropPolls(transaction, [pollId]);
      return row.communityId;
    });
  }

  /** The staff removed it. Gone already is no error. */
  async removeByStaff(pollId: string): Promise<void> {
    await inTransaction(this.pool, (transaction) => dropPolls(transaction, [pollId]));
  }

  private async withOptions(
    database: Pool | PoolClient,
    rows: PollRow[],
    viewerId: string,
  ): Promise<Poll[]> {
    const ids = rows.map(({ id }) => id);
    const [options, votes] = await Promise.all([
      database.query<{ pollId: string; text: string; votes: number; image: string | null }>(
        `SELECT poll_id::text AS "pollId", text, votes, image FROM poll_options
         WHERE poll_id = ANY($1::uuid[]) ORDER BY poll_id, position`,
        [ids],
      ),
      database.query<{ pollId: string; positions: number[] }>(
        `SELECT poll_id::text AS "pollId", positions FROM poll_votes
         WHERE poll_id = ANY($1::uuid[]) AND user_id = $2`,
        [ids, viewerId],
      ),
    ]);
    return rows.map((row) => ({
      id: row.id,
      communityId: row.communityId,
      authorId: row.authorId,
      question: row.question,
      descriptionHtml: render(row.description, false),
      multiple: row.multiple,
      openToAll: row.openToAll,
      options: options.rows
        .filter(({ pollId }) => pollId === row.id)
        .map(({ text, votes: count, image }) => ({ text, votes: count, image: photoOf(image) })),
      totalVotes: row.totalVotes,
      createdAt: row.createdAt.getTime(),
      endsAt: row.endsAt?.getTime(),
      voted: votes.rows.find(({ pollId }) => pollId === row.id)?.positions ?? [],
    }));
  }
}

export async function pollRow(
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

/** Each option's count, and one more or one fewer of who voted in the poll, together. */
export async function countVotes(
  transaction: PoolClient,
  pollId: string,
  options: number[],
  change: 1 | -1,
): Promise<void> {
  // The poll first: two votes in the same poll then never wait for each other's options in a ring.
  await transaction.query('UPDATE polls SET total_votes = total_votes + $2 WHERE id = $1', [
    pollId,
    change,
  ]);
  await transaction.query(
    `UPDATE poll_options SET votes = votes + $3
     WHERE poll_id = $1 AND position = ANY($2::smallint[])`,
    [pollId, options, change],
  );
}

/** Polls go now, their votes and comments with them; their images with the cleanup. */
export async function dropPolls(transaction: PoolClient, pollIds: string[]): Promise<void> {
  if (!pollIds.length) return;
  const { rows } = await transaction.query<{ image: string }>(
    'SELECT image::text FROM poll_options WHERE poll_id = ANY($1::uuid[]) AND image IS NOT NULL',
    [pollIds],
  );
  await noteForCleanup(
    transaction,
    'photo',
    rows.map(({ image }) => image),
  );
  await transaction.query('DELETE FROM polls WHERE id = ANY($1::uuid[])', [pollIds]);
}
