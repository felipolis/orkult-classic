import type { API, Types } from '@opensearch-project/opensearch';

/**
 * The indexes of the search. Each is reached by an alias of its kind's name, over an index named
 * after the time it was built: building one again swaps the alias in one step.
 */
export const KINDS = ['people', 'communities', 'topics', 'apps'] as const;
export type Kind = (typeof KINDS)[number];
/** What "pesquisa do orkut" finds. Apps are found only from their directory, as in 2008. */
export type SiteKind = Exclude<Kind, 'apps'>;

/** Above any version an owner service gives: whatever arrives later loses to "gone". */
export const GONE_VERSION = 2 ** 62;

/** The physical indexes of a kind are "<kind>-<when it was built>". */
export function isIndexOf(kind: Kind, index: string): boolean {
  return new RegExp(`^${kind}-\\d+$`).test(index);
}

const SETTINGS: Types.Indices_Common.IndexSettings = {
  number_of_shards: 1,
  number_of_replicas: 0,
  // Results, pages and "mais de 1000" never go past the first thousand.
  max_result_window: 1_000,
  analysis: {
    filter: {
      portuguese_light: { type: 'stemmer', language: 'light_portuguese' },
      shingles: { type: 'shingle', min_shingle_size: 2, max_shingle_size: 3 },
    },
    normalizer: {
      // "São Paulo" and "sao paulo" are the same place.
      folded: { type: 'custom', filter: ['lowercase', 'asciifolding'] },
    },
    analyzer: {
      // Names: a letter with or without its accent is the same, and nothing else changes.
      folded: { type: 'custom', tokenizer: 'standard', filter: ['lowercase', 'asciifolding'] },
      // Words of a text: also "receitas" finds "receita".
      words: {
        type: 'custom',
        tokenizer: 'standard',
        filter: ['lowercase', 'portuguese_light', 'asciifolding'],
      },
      // Runs of two and three words, from which "você quis dizer" writes a query again.
      suggest: {
        type: 'custom',
        tokenizer: 'standard',
        filter: ['lowercase', 'asciifolding', 'shingles'],
      },
    },
  },
};

const GONE = { type: 'boolean' } as const;
/** Marked by the staff: left out for whoever keeps the safety filter on. */
const UNSAFE = { type: 'boolean' } as const;
const SUGGEST = { type: 'text', analyzer: 'suggest' } as const;
const KEYWORD = { type: 'keyword' } as const;

const MAPPINGS: Record<Kind, Types.Common_Mapping.TypeMapping> = {
  people: {
    dynamic: 'strict',
    properties: {
      gone: GONE,
      name: { type: 'text', analyzer: 'folded', copy_to: 'suggest' },
      gender: KEYWORD,
      relationship: KEYWORD,
      birth_year: { type: 'integer' },
      city: { type: 'keyword', normalizer: 'folded' },
      state: { type: 'keyword', normalizer: 'folded' },
      country: KEYWORD,
      languages: KEYWORD,
      children: KEYWORD,
      sexual_orientation: KEYWORD,
      unsafe: UNSAFE,
      suggest: SUGGEST,
    },
  },
  communities: {
    dynamic: 'strict',
    properties: {
      gone: GONE,
      name: {
        type: 'text',
        analyzer: 'folded',
        copy_to: 'suggest',
        fields: { words: { type: 'text', analyzer: 'words' } },
      },
      description: { type: 'text', analyzer: 'words' },
      category: KEYWORD,
      language: KEYWORD,
      country: KEYWORD,
      member_count: { type: 'integer' },
      unsafe: UNSAFE,
      suggest: SUGGEST,
    },
  },
  topics: {
    dynamic: 'strict',
    properties: {
      gone: GONE,
      community_id: KEYWORD,
      title: { type: 'text', analyzer: 'words', copy_to: 'suggest' },
      text: { type: 'text', analyzer: 'words' },
      post_count: { type: 'integer' },
      last_post_at: { type: 'date', format: 'epoch_millis' },
      shown: { type: 'boolean' },
      unsafe: UNSAFE,
      suggest: SUGGEST,
    },
  },
  // Only the apps in the directory: those waiting for the staff are never told.
  apps: {
    dynamic: 'strict',
    properties: {
      gone: GONE,
      title: {
        type: 'text',
        analyzer: 'folded',
        fields: { words: { type: 'text', analyzer: 'words' } },
      },
      author: { type: 'text', analyzer: 'folded' },
      description: { type: 'text', analyzer: 'words' },
    },
  },
};

/** What a new index of this kind is made with. */
export function definitionOf(kind: Kind): API.Indices_Create_RequestBody {
  return { settings: { index: SETTINGS }, mappings: MAPPINGS[kind] };
}
