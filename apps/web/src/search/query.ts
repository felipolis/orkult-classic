import type { Filters } from '@orkult/contracts/search';
import { Tab } from '@orkult/contracts/search';
import {
  LAST_PAGE,
  MAX_QUERY_LENGTH,
  OLDEST_AGE,
  YOUNGEST_AGE,
} from '@orkult/contracts/search-rules';

/** The tabs of the results, as their addresses name them. */
export const TABS = {
  all: Tab.TAB_ALL,
  people: Tab.TAB_PEOPLE,
  communities: Tab.TAB_COMMUNITIES,
  topics: Tab.TAB_TOPICS,
} as const;
export type TabName = keyof typeof TABS;

/** What a search is: its words, tab, page and filters, all in its address. */
export type SearchQuery = { words: string; tab: TabName; page: number; filters: Filters };

/** The name of each filter in the address. */
const FILTER_PARAMS = {
  country: 'country',
  language: 'language',
  gender: 'gender',
  minAge: 'minAge',
  maxAge: 'maxAge',
  relationship: 'relationship',
  children: 'children',
  sexualOrientation: 'orientation',
  category: 'category',
} as const satisfies Record<keyof Filters, string>;

const AGES = new Set(['minAge', 'maxAge']);

/**
 * The search an address asks for. Whatever was typed into it is only cut to size here: a filter
 * that is no option is refused by Busca, and the page then says nothing was found.
 */
export function queryOf(params: Record<string, string | string[] | undefined>): SearchQuery {
  const one = (name: string) => {
    const value = params[name];
    return typeof value === 'string' ? value.trim() : undefined;
  };
  const tab = one('tab');
  const filters: Filters = {};
  for (const [key, name] of Object.entries(FILTER_PARAMS) as [keyof Filters, string][]) {
    const value = one(name);
    if (!value) continue;
    if (AGES.has(key)) {
      const age = Math.trunc(Number(value));
      if (age >= YOUNGEST_AGE && age <= OLDEST_AGE) Object.assign(filters, { [key]: age });
    } else {
      Object.assign(filters, { [key]: value.slice(0, 60) });
    }
  }
  return {
    words: (one('q') ?? '').slice(0, MAX_QUERY_LENGTH),
    tab: tab && tab in TABS ? (tab as TabName) : 'all',
    page: Math.max(1, Math.min(LAST_PAGE, Math.trunc(Number(one('page'))) || 1)),
    filters,
  };
}

/** The address of a search; the first page and "todos os resultados" are left out. */
export function searchLink(query: SearchQuery): string {
  const params = new URLSearchParams({ q: query.words });
  if (query.tab !== 'all') params.set('tab', query.tab);
  for (const [key, name] of Object.entries(FILTER_PARAMS) as [keyof Filters, string][]) {
    const value = query.filters[key];
    if (value !== undefined) params.set(name, String(value));
  }
  if (query.page > 1) params.set('page', String(query.page));
  return `/search?${params}`;
}

/** The same search on another tab, page or filter: anything else starts again at page one. */
export function changed(query: SearchQuery, changes: Partial<Omit<SearchQuery, 'words'>>): string {
  return searchLink({ ...query, page: 1, ...changes });
}

/** The fields of a form that searches again with everything but what the form itself asks. */
export function keptFields(query: SearchQuery, asked: readonly string[]): [string, string][] {
  const params = new URLSearchParams(searchLink({ ...query, page: 1 }).split('?')[1]);
  return [...params].filter(([name]) => !asked.includes(name));
}

export { FILTER_PARAMS };
