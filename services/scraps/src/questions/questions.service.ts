import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  MAX_ANSWER_LENGTH,
  MAX_ANSWERS,
  MAX_LABEL_LENGTH,
  MAX_QUESTION_LENGTH,
  plain,
  QUESTIONS_PER_DAY,
  QUESTIONS_PER_PAGE,
} from '@orkult/contracts/question-rules';
import { AnswerDenial, AskDenial, type Question } from '@orkult/contracts/questions';
import { render } from '@orkult/formatting';
import { inTransaction, type Limit, Limits, LiveNotices, lockPeople } from '@orkult/service-kit';
import { Pool } from 'pg';
import { PeopleClient } from '../clients/people.client.js';
import { anyErased, erasedAmong } from '../lifecycle/erased.js';
import { Routing } from './routing.js';

const ASKED: Limit = {
  name: 'scraps:questions',
  times: QUESTIONS_PER_DAY,
  everySeconds: 24 * 60 * 60,
};

type QuestionRow = {
  id: string;
  askerId: string;
  text: string;
  label: string;
  amongFriends: boolean;
  askedAt: Date;
};
type AnswerRow = {
  id: string;
  questionId: string;
  authorId: string;
  text: string;
  thanked: boolean;
  seen: boolean;
  answeredAt: Date;
};

const COLUMNS = `questions.id, asker_id::text AS "askerId", text, label,
  among_friends AS "amongFriends", asked_at AS "askedAt"`;
/** The questions of $1 that $2, a friend, may see. */
const SHOWN_TO_FRIEND = `asker_id = $1 AND (among_friends
  OR EXISTS (SELECT FROM asked WHERE question_id = questions.id AND user_id = $2))`;

/**
 * "Pergunte aos amigos", as the blogs of November 2007 tell it: the question, a label, and
 * either all friends, of whom the likely ones are told, or only the ones chosen. The answers
 * stay together under the question, and the asker may thank for each.
 */
@Injectable()
export class QuestionsService {
  constructor(
    private readonly pool: Pool,
    private readonly people: PeopleClient,
    private readonly routing: Routing,
    private readonly limits: Limits,
    private readonly live: LiveNotices,
  ) {}

  async ask(
    askerId: string,
    typed: string,
    typedLabel: string,
    chosenIds: string[],
  ): Promise<string | AskDenial> {
    const text = typed.trim();
    const label = typedLabel.trim();
    if (!text) return AskDenial.ASK_DENIAL_EMPTY;
    if (text.length > MAX_QUESTION_LENGTH) return AskDenial.ASK_DENIAL_TOO_LONG;
    if (label.length > MAX_LABEL_LENGTH) return AskDenial.ASK_DENIAL_LABEL_TOO_LONG;
    const among = chosenIds.length === 0;
    const told = among
      ? await this.routing.whoMayKnow(await this.people.closeFriends(askerId), text, label)
      : await this.people.closeAmong(askerId, [...new Set(chosenIds)]);
    if (told.length === 0) return AskDenial.ASK_DENIAL_NOBODY;
    if (!(await this.limits.allows(ASKED, askerId))) return AskDenial.ASK_DENIAL_TOO_MANY_TODAY;

    const id = randomUUID();
    const kept = await inTransaction(this.pool, async (transaction) => {
      // Whoever is leaving waits for this, or this sees that they left.
      await lockPeople(transaction, askerId, ...told);
      const erased = await erasedAmong(transaction, askerId, ...told);
      const staying = told.filter((id) => !erased.has(id));
      if (erased.has(askerId) || staying.length === 0) return false;
      await transaction.query(
        `INSERT INTO questions (id, asker_id, text, label, label_key, among_friends)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, askerId, text, label, plain(label), among],
      );
      await transaction.query(
        'INSERT INTO asked (question_id, user_id) SELECT $1, unnest($2::bigint[])',
        [id, staying],
      );
      return true;
    });
    if (!kept) return AskDenial.ASK_DENIAL_NOBODY;
    await Promise.all(told.map((userId) => this.live.tell(userId, { changed: 'questions' })));
    return id;
  }

  /** The denial, or nothing when the answer was kept. */
  async answer(
    authorId: string,
    questionId: string,
    typed: string,
  ): Promise<AnswerDenial | undefined> {
    const text = typed.trim();
    if (!text) return AnswerDenial.ANSWER_DENIAL_EMPTY;
    if (text.length > MAX_ANSWER_LENGTH) return AnswerDenial.ANSWER_DENIAL_TOO_LONG;
    const noQuestion = AnswerDenial.ANSWER_DENIAL_NO_QUESTION;
    const { rows } = await this.pool.query<{ askerId: string }>(
      'SELECT asker_id::text AS "askerId" FROM questions WHERE id = $1',
      [questionId],
    );
    const askerId = rows[0]?.askerId;
    if (!askerId || askerId === authorId) return noQuestion;
    const between = await this.people.between(authorId, askerId);
    if (!between.close) return noQuestion;
    const hidden = between.ownerIgnoresAuthor;

    const denial = await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, authorId, askerId);
      if (await anyErased(transaction, authorId, askerId)) return noQuestion;
      // Held until the end: a question being removed waits, and takes this answer with it.
      const { rowCount: seen } = await transaction.query(
        `SELECT FROM questions WHERE ${SHOWN_TO_FRIEND} AND id = $3 FOR SHARE OF questions`,
        [askerId, authorId, questionId],
      );
      if (!seen) return noQuestion;
      // Exact, with the asker locked. Said to the ignored too, so it tells them nothing.
      const { rows: given } = await transaction.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM answers WHERE question_id = $1 AND NOT hidden',
        [questionId],
      );
      if ((given[0]?.total ?? 0) >= MAX_ANSWERS) return AnswerDenial.ANSWER_DENIAL_ENOUGH;
      const { rowCount: kept } = await transaction.query(
        `INSERT INTO answers (id, question_id, author_id, text, hidden) VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (question_id, author_id) DO NOTHING`,
        [randomUUID(), questionId, authorId, text, hidden],
      );
      if (!kept) return AnswerDenial.ANSWER_DENIAL_ALREADY_ANSWERED;
      await transaction.query(
        'UPDATE asked SET done = true WHERE question_id = $1 AND user_id = $2',
        [questionId, authorId],
      );
      return undefined;
    });
    if (denial === undefined && !hidden) await this.live.tell(askerId, { changed: 'questions' });
    return denial;
  }

  async skip(userId: string, questionId: string): Promise<void> {
    await this.pool.query('UPDATE asked SET done = true WHERE question_id = $1 AND user_id = $2', [
      questionId,
      userId,
    ]);
  }

  async thank(askerId: string, answerId: string, thanked: boolean): Promise<void> {
    await this.pool.query(
      `UPDATE answers SET thanked = $3 FROM questions
       WHERE answers.id = $1 AND questions.id = question_id AND asker_id = $2 AND NOT hidden`,
      [answerId, askerId, thanked],
    );
  }

  async remove(askerId: string, questionId: string): Promise<void> {
    await this.pool.query('DELETE FROM questions WHERE id = $1 AND asker_id = $2', [
      questionId,
      askerId,
    ]);
  }

  /** Its author or the asker; anyone else changes nothing. */
  async removeAnswer(userId: string, answerId: string): Promise<void> {
    await this.pool.query(
      `DELETE FROM answers USING questions
       WHERE answers.id = $1 AND questions.id = question_id
         AND (author_id = $2 OR (asker_id = $2 AND NOT hidden))`,
      [answerId, userId],
    );
  }

  async list(
    askerId: string,
    viewerId: string,
    page: number,
  ): Promise<{ questions: Question[]; total: number }> {
    const own = askerId === viewerId;
    if (!own && !(await this.people.between(viewerId, askerId)).close) {
      return { questions: [], total: 0 };
    }
    const shown = own ? 'asker_id = $1 AND $2::bigint IS NOT NULL' : SHOWN_TO_FRIEND;
    const [{ rows }, { rows: totals }] = await Promise.all([
      this.pool.query<QuestionRow>(
        `SELECT ${COLUMNS} FROM questions WHERE ${shown}
         ORDER BY asked_at DESC, id LIMIT $3 OFFSET $4`,
        [askerId, viewerId, QUESTIONS_PER_PAGE, (page - 1) * QUESTIONS_PER_PAGE],
      ),
      this.pool.query<{ total: number }>(
        `SELECT count(*)::int AS total FROM questions WHERE ${shown}`,
        [askerId, viewerId],
      ),
    ]);
    const questions = await this.withAnswers(rows, viewerId);
    if (own) {
      // Exactly the ones just read: an answer that came meanwhile is still new.
      const fresh = questions.flatMap(({ answers }) =>
        answers.filter((answer) => answer.fresh).map(({ id }) => id),
      );
      if (fresh.length > 0) {
        await this.pool.query('UPDATE answers SET seen = true WHERE id = ANY($1)', [fresh]);
      }
    }
    return { questions, total: totals[0]?.total ?? 0 };
  }

  async listToAnswer(userId: string): Promise<{ questions: Question[]; total: number }> {
    const askerIds = await this.askersWaiting(userId);
    if (askerIds.length === 0) return { questions: [], total: 0 };
    const waiting = `FROM questions JOIN asked ON question_id = questions.id
       WHERE user_id = $1 AND NOT done AND asker_id = ANY($2::bigint[])`;
    const [{ rows }, { rows: totals }] = await Promise.all([
      this.pool.query<QuestionRow>(
        `SELECT ${COLUMNS} ${waiting} ORDER BY asked_at DESC, questions.id LIMIT $3`,
        [userId, askerIds, QUESTIONS_PER_PAGE],
      ),
      this.pool.query<{ total: number }>(`SELECT count(*)::int AS total ${waiting}`, [
        userId,
        askerIds,
      ]),
    ]);
    return { questions: await this.withAnswers(rows, userId), total: totals[0]?.total ?? 0 };
  }

  async countNews(userId: string): Promise<{ toAnswer: number; newAnswers: number }> {
    const askerIds = await this.askersWaiting(userId);
    const { rows } = await this.pool.query<{ toAnswer: number; newAnswers: number }>(
      `SELECT
         (SELECT count(*)::int FROM asked JOIN questions ON questions.id = question_id
          WHERE user_id = $1 AND NOT done AND asker_id = ANY($2::bigint[])) AS "toAnswer",
         (SELECT count(*)::int FROM answers JOIN questions ON questions.id = question_id
          WHERE asker_id = $1 AND NOT seen AND NOT hidden) AS "newAnswers"`,
      [userId, askerIds],
    );
    return rows[0] ?? { toAnswer: 0, newAnswers: 0 };
  }

  async hasAny(askerId: string, viewerId: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `SELECT FROM questions WHERE ${SHOWN_TO_FRIEND} LIMIT 1`,
      [askerId, viewerId],
    );
    return Boolean(rowCount) && (await this.people.between(viewerId, askerId)).close;
  }

  /** Someone left Orkult: what they asked goes with its answers, and so does what they answered. */
  async erase(userId: string): Promise<void> {
    await inTransaction(this.pool, async (transaction) => {
      await lockPeople(transaction, userId);
      await transaction.query(
        'INSERT INTO erased_users (user_id) VALUES ($1) ON CONFLICT DO NOTHING',
        [userId],
      );
      await transaction.query('DELETE FROM questions WHERE asker_id = $1', [userId]);
      await transaction.query('DELETE FROM answers WHERE author_id = $1', [userId]);
      await transaction.query('DELETE FROM asked WHERE user_id = $1', [userId]);
    });
  }

  /** Who asked and still waits, of those who are friends today, with neither ignoring the other. */
  private async askersWaiting(userId: string): Promise<string[]> {
    const { rows } = await this.pool.query<{ askerId: string }>(
      `SELECT DISTINCT asker_id::text AS "askerId" FROM questions
       JOIN asked ON question_id = questions.id WHERE user_id = $1 AND NOT done`,
      [userId],
    );
    return this.people.closeAmong(
      userId,
      rows.map(({ askerId }) => askerId),
    );
  }

  /** The answers the viewer may read: the hidden ones only by who wrote them. */
  private async withAnswers(rows: QuestionRow[], viewerId: string): Promise<Question[]> {
    const ids = rows.map(({ id }) => id);
    if (ids.length === 0) return [];
    const [{ rows: answers }, { rows: told }] = await Promise.all([
      this.pool.query<AnswerRow>(
        `SELECT id, question_id AS "questionId", author_id::text AS "authorId", text, thanked,
           seen, answered_at AS "answeredAt"
         FROM answers WHERE question_id = ANY($1) AND (NOT hidden OR author_id = $2)
         ORDER BY answered_at, id`,
        [ids, viewerId],
      ),
      this.pool.query<{ questionId: string; userId: string }>(
        `SELECT question_id AS "questionId", user_id::text AS "userId"
         FROM asked JOIN questions ON questions.id = question_id
         WHERE question_id = ANY($1) AND asker_id = $2 ORDER BY user_id`,
        [ids, viewerId],
      ),
    ]);
    return rows.map((row) => ({
      id: row.id,
      askerId: row.askerId,
      html: render(row.text, false),
      label: row.label,
      amongFriends: row.amongFriends,
      askedAt: row.askedAt.getTime(),
      answers: answers
        .filter(({ questionId }) => questionId === row.id)
        .map((answer) => ({
          id: answer.id,
          authorId: answer.authorId,
          html: render(answer.text, false),
          thanked: answer.thanked,
          answeredAt: answer.answeredAt.getTime(),
          fresh: row.askerId === viewerId && !answer.seen,
        })),
      toldIds: told.filter(({ questionId }) => questionId === row.id).map(({ userId }) => userId),
    }));
  }
}
