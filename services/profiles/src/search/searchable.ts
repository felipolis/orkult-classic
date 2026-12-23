import { ProfileEvent, type ProfileSearchable } from '@orkult/contracts/profiles-events';
import { announce } from '@orkult/service-kit';
import type { Pool, PoolClient } from 'pg';
import type { AudienceName } from '../general/fields.js';

/** What the search reads of the general tab: only what everyone sees reaches it. */
type SearchRow = {
  userId: string;
  version: string;
  firstName: string;
  lastName: string;
  gender: string;
  relationship: string;
  relationshipAudience: AudienceName;
  birthYear: number;
  birthYearAudience: AudienceName;
  city: string;
  state: string;
  country: string;
  placeAudience: AudienceName;
  /** Outside "everyone", only what every profile shows reaches the search. */
  pageAudience: AudienceName;
  /** Each field of the list below someone filled in, and who sees it. */
  fields: { name: string; values: string[]; audience: AudienceName }[];
};

/**
 * The fields a filter of the search uses. "languages" and "children" have no key: whoever sees
 * the whole profile sees them; "sexualOrientation" has a key of its own, "friends" until it is chosen.
 */
const FILTERED_FIELDS = ['languages', 'children', 'sexualOrientation'];
const NO_ANSWER = 'no-answer';

const SELECT_SEARCHABLE = `
  SELECT g.user_id::text AS "userId", g.search_version::text AS version,
    g.first_name AS "firstName", g.last_name AS "lastName", g.gender, g.relationship,
    g.relationship_audience AS "relationshipAudience",
    g.birth_year AS "birthYear", g.birth_year_audience AS "birthYearAudience", g.city, g.state,
    g.country, g.place_audience AS "placeAudience", g.page_audience AS "pageAudience", g.unsafe,
    coalesce((
      SELECT json_agg(json_build_object(
        'name', f.name, 'values', f."values",
        'audience', CASE f.name
          WHEN 'sexualOrientation' THEN coalesce(k.audience, 'friends')
          ELSE 'everyone' END))
      FROM fields f
      LEFT JOIN field_keys k ON k.user_id = f.user_id AND k.key = f.name
      WHERE f.user_id = g.user_id AND f.name = ANY('{${FILTERED_FIELDS.join(',')}}')
    ), '[]') AS fields
  FROM general g`;

function searchableOf(row: SearchRow & { unsafe: boolean }): ProfileSearchable {
  const shown = (audience: AudienceName) => audience === 'everyone';
  const fields = shown(row.pageAudience) ? row.fields : [];
  const field = (name: string) =>
    fields.find((each) => each.name === name && shown(each.audience))?.values ?? [];
  const answer = (name: string) => field(name).find((value) => value !== NO_ANSWER);
  return {
    userId: row.userId,
    version: Number(row.version),
    firstName: row.firstName,
    lastName: row.lastName,
    gender: row.gender,
    relationship:
      shown(row.relationshipAudience) && row.relationship !== 'no answer'
        ? row.relationship
        : undefined,
    birthYear: shown(row.birthYearAudience) ? row.birthYear : undefined,
    ...(shown(row.placeAudience)
      ? { city: row.city || undefined, state: row.state || undefined, country: row.country }
      : {}),
    languages: field('languages'),
    children: answer('children'),
    sexualOrientation: answer('sexualOrientation'),
    unsafe: row.unsafe,
  };
}

/**
 * After a change the search may care about, in the same transaction: the profile takes a new
 * version, and goes out whole, as it is now.
 */
export async function announceSearchable(transaction: PoolClient, userId: string): Promise<void> {
  await transaction.query(
    `UPDATE general SET search_version = nextval('search_versions') WHERE user_id = $1`,
    [userId],
  );
  const { rows } = await transaction.query<SearchRow & { unsafe: boolean }>(
    `${SELECT_SEARCHABLE} WHERE g.user_id = $1 AND NOT g.removed`,
    [userId],
  );
  const row = rows[0];
  if (!row) return;
  await announce(transaction, {
    topic: 'profiles',
    key: userId,
    payload: ProfileEvent.encode({
      event: { $case: 'searchable', value: searchableOf(row) },
    }).finish(),
  });
}

/** A page of every profile, in order of id, for building the search's index again. */
export async function listSearchable(
  pool: Pool,
  afterUserId: string | undefined,
  limit: number,
): Promise<ProfileSearchable[]> {
  const { rows } = await pool.query<SearchRow & { unsafe: boolean }>(
    `${SELECT_SEARCHABLE} WHERE g.user_id > $1 AND NOT g.removed ORDER BY g.user_id LIMIT $2`,
    [afterUserId ?? '0', limit],
  );
  return rows.map(searchableOf);
}
