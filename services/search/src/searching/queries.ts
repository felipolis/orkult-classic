import type { Types } from '@opensearch-project/opensearch';
import type { Filters } from '@orkult/contracts/search';
import type { SiteKind } from '../indexes/kinds.js';

/** Where the viewer lives, as everyone sees it: people nearby come before the others. */
export type Place = { city?: string; state?: string; country?: string };

type Query = Types.Common_QueryDsl.QueryContainer;

const PEOPLE_ONLY = [
  'gender',
  'minAge',
  'maxAge',
  'relationship',
  'children',
  'sexualOrientation',
] as const;

/**
 * What each kind must match beyond the words, or undefined when the filters leave it out: a
 * filter of people leaves communities and topics out, the category people and topics, and the
 * place and language topics, which have neither.
 */
export function filtersOf(kind: SiteKind, filters: Filters, thisYear: number): Query[] | undefined {
  const chosen = (key: keyof Filters) => filters[key] !== undefined;
  const term = (field: string, value: string | boolean): Query => ({
    term: { [field]: { value } },
  });
  switch (kind) {
    case 'people': {
      if (chosen('category')) return undefined;
      const clauses: Query[] = [];
      if (filters.country) clauses.push(term('country', filters.country));
      if (filters.language) clauses.push(term('languages', filters.language));
      if (filters.gender) clauses.push(term('gender', filters.gender));
      if (filters.relationship) clauses.push(term('relationship', filters.relationship));
      if (filters.children) clauses.push(term('children', filters.children));
      if (filters.sexualOrientation) {
        clauses.push(term('sexual_orientation', filters.sexualOrientation));
      }
      // Only those who show their year of birth have an age to filter by.
      if (filters.minAge !== undefined) {
        clauses.push({ range: { birth_year: { lte: thisYear - filters.minAge } } });
      }
      if (filters.maxAge !== undefined) {
        clauses.push({ range: { birth_year: { gte: thisYear - filters.maxAge - 1 } } });
      }
      return clauses;
    }
    case 'communities': {
      if (PEOPLE_ONLY.some(chosen)) return undefined;
      const clauses: Query[] = [];
      if (filters.country) clauses.push(term('country', filters.country));
      if (filters.language) clauses.push(term('language', filters.language));
      if (filters.category) clauses.push(term('category', filters.category));
      return clauses;
    }
    case 'topics': {
      const any = Object.values(filters).some((value) => value !== undefined);
      return any ? undefined : [term('shown', true)];
    }
  }
}

/** The query of a kind: its words, its filters, and what puts some before others. */
export function queryOf(kind: SiteKind, words: string, filters: Query[], place: Place): Query {
  const gone = [{ term: { gone: true } }];
  const all = (field: string, boost = 1): Query => ({
    match: { [field]: { query: words, operator: 'and', boost } },
  });
  const near = (field: keyof Place, boost: number): Query[] => {
    const value = place[field];
    return value ? [{ term: { [field]: { value, boost } } }] : [];
  };
  switch (kind) {
    case 'people':
      return {
        bool: {
          must: [all('name')],
          filter: filters,
          must_not: gone,
          // Nearby first: the same city, then the same state and country.
          should: [...near('city', 1.5), ...near('state', 0.5), ...near('country', 0.5)],
        },
      };
    case 'communities':
      return {
        function_score: {
          query: {
            bool: {
              should: [all('name', 3), all('name.words', 2), all('description')],
              minimum_should_match: 1,
              filter: filters,
              must_not: gone,
            },
          },
          // A little ahead for more members: 20.000 add about what one more word found does.
          functions: [
            {
              field_value_factor: { field: 'member_count', modifier: 'log1p', missing: 0 },
              weight: 0.3,
            },
          ],
          boost_mode: 'sum',
        },
      };
    case 'topics':
      return {
        function_score: {
          query: {
            bool: {
              should: [all('title', 2), all('text')],
              minimum_should_match: 1,
              filter: filters,
              must_not: gone,
            },
          },
          // A little ahead for a recent post: half as much a month later.
          functions: [
            { gauss: { last_post_at: { origin: 'now', scale: '30d', decay: 0.5 } }, weight: 1 },
          ],
          boost_mode: 'sum',
        },
      };
  }
}

/** The search box of the directory: the title counts most, then the author, then the text. */
export function appQueryOf(words: string): Query {
  const all = (field: string, boost = 1): Query => ({
    match: { [field]: { query: words, operator: 'and', boost } },
  });
  return {
    bool: {
      should: [all('title', 3), all('title.words', 2), all('author', 2), all('description')],
      minimum_should_match: 1,
      must_not: [{ term: { gone: true } }],
    },
  };
}

/**
 * "Você quis dizer": the words written again from those in the indexes, kept only if they find
 * something anyone may see, so it never tells of a topic of members, or of who left.
 */
export function suggestionOf(words: string): Types.Core_Search.Suggester {
  return {
    text: words,
    again: {
      phrase: {
        field: 'suggest',
        size: 3,
        max_errors: 2,
        // Across three indexes, those without the word think best of what was typed: every
        // correction that finds something is kept, and the one that is just the input dropped.
        confidence: 0,
        direct_generator: [{ field: 'suggest', suggest_mode: 'always' }],
        collate: {
          query: {
            source: {
              bool: {
                must: { match: { suggest: { query: '{{suggestion}}', operator: 'and' } } },
                must_not: [{ term: { gone: true } }, { term: { shown: false } }],
              },
            },
          },
          prune: false,
        },
      },
    },
  };
}
