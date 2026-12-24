import { Injectable } from '@nestjs/common';
import { FRIENDS_TOLD, plain, wordsOf } from '@orkult/contracts/question-rules';
import { Pool } from 'pg';
import { PeopleClient } from '../clients/people.client.js';

/** As many words as Perfil takes at once. */
const MOST_WORDS = 50;
/** What each sign of knowing is worth [inferred: 2007 told of the signs, not of how they weigh]. */
const THANKED = 5;
const INTERESTED = 4;
const ANSWERED = 2;
/** Answering often counts a little, and only to a point: the same few are not asked everything. */
const HELPFUL = 0.2;
const HELPFUL_MOST = 5;

/**
 * "Ask among friends": Orkut chose who may have an interesting answer "based on their answering
 * history and interests" (November 2007). Here: who answered about the same label, and was
 * thanked for it, and who writes about the subject in the profile. The rest is luck, so
 * everyone is asked sometimes.
 */
@Injectable()
export class Routing {
  constructor(
    private readonly pool: Pool,
    private readonly people: PeopleClient,
  ) {}

  async whoMayKnow(friendIds: string[], question: string, label: string): Promise<string[]> {
    if (friendIds.length <= FRIENDS_TOLD) return friendIds;
    const words = wordsOf(`${label} ${question}`).slice(0, MOST_WORDS);
    const [history, interested] = await Promise.all([
      this.history(friendIds, label),
      this.people.interestedIn(friendIds, words),
    ]);
    const likes = new Set(interested);
    return friendIds
      .map((id) => ({
        id,
        points: (history.get(id) ?? 0) + (likes.has(id) ? INTERESTED : 0) + Math.random(),
      }))
      .toSorted((one, other) => other.points - one.points)
      .slice(0, FRIENDS_TOLD)
      .map(({ id }) => id);
  }

  private async history(friendIds: string[], label: string): Promise<Map<string, number>> {
    const { rows } = await this.pool.query<{ id: string; points: number }>(
      `SELECT author_id::text AS id,
         (count(*) FILTER (WHERE label_key = $2 AND $2 <> '') * $3::float8
           + count(*) FILTER (WHERE label_key = $2 AND $2 <> '' AND thanked) * $4::float8
           + least(count(*), $5) * $6::float8) AS points
       FROM answers JOIN questions ON questions.id = question_id
       WHERE author_id = ANY($1::bigint[]) AND NOT hidden
       GROUP BY author_id`,
      [friendIds, plain(label), ANSWERED, THANKED, HELPFUL_MOST, HELPFUL],
    );
    return new Map(rows.map(({ id, points }) => [id, points]));
  }
}
