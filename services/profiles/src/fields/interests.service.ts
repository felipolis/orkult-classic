import { Injectable } from '@nestjs/common';
import { Pool } from 'pg';

/** What someone likes. None of these has a key: whoever sees the profile sees them. */
const INTERESTS = [
  'passions',
  'sports',
  'activities',
  'books',
  'music',
  'tvShows',
  'movies',
  'cuisines',
];
const ACCENTED = 'áàâãäéèêëíìîïóòôõöúùûüçñ';
const BARE = 'aaaaaeeeeiiiiooooouuuucn';

/** Who, among some people, writes about a subject in their profile. */
@Injectable()
export class InterestsService {
  constructor(private readonly pool: Pool) {}

  async interestedIn(userIds: string[], words: string[]): Promise<string[]> {
    if (userIds.length === 0 || words.length === 0) return [];
    const { rows } = await this.pool.query<{ userId: string }>(
      `SELECT DISTINCT user_id::text AS "userId" FROM fields JOIN general USING (user_id)
       WHERE user_id = ANY($1::bigint[]) AND NOT removed AND name = ANY($2)
         AND to_tsvector('simple', translate(lower(array_to_string("values", ' ')), $3, $4))
           @@ to_tsquery('simple', $5)`,
      [userIds, INTERESTS, ACCENTED, BARE, words.map((word) => `${word}:*`).join(' | ')],
    );
    return rows.map(({ userId }) => userId);
  }
}
