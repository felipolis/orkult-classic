/** Rules about the search that the site and Busca keep alike. */

import { MIN_AGE } from './people-rules.js';
import { FIELD_BY_NAME } from './profile-fields.js';

/** "Resultados 1 - 12 de mais de 1000" (results page, november 2008). */
export const RESULTS_PER_PAGE = 12;
/** No result past the thousandth: "mais de 1000" and no page after it. */
export const MOST_RESULTS = 1_000;
export const LAST_PAGE = Math.ceil(MOST_RESULTS / RESULTS_PER_PAGE);
/** Long enough for a full name or a title [inferred]. */
export const MAX_QUERY_LENGTH = 100;
/** The ages the filter of people offers, from the youngest anyone on Orkult may be [inferred]. */
export const YOUNGEST_AGE = MIN_AGE;
export const OLDEST_AGE = 99;

/** The relationships, as Perfil keeps them, anyone may be found by: all but "no answer". */
export const SEARCHABLE_RELATIONSHIPS = [
  'single',
  'married',
  'committed',
  'open marriage',
  'open relationship',
] as const;

/** The answers of a field of the profile anyone may be found by: all but "não há resposta". */
export function searchableAnswers(name: string): [string, ...string[]] {
  const field = FIELD_BY_NAME.get(name);
  const [first, ...rest] =
    field && 'options' in field ? field.options.filter((option) => option !== 'no-answer') : [];
  if (first === undefined) throw new Error(`${name} is no field of choices`);
  return [first, ...rest];
}
