import { MAX_QUERY_LENGTH } from '@orkult/contracts/search-rules';
import { searchLink } from '@/features/search/query.ts';

/** The fields of "social" that say what someone likes: their entries are links to a search. */
const INTERESTS = new Set([
  'passions',
  'sports',
  'activities',
  'books',
  'music',
  'tvShows',
  'movies',
  'cuisines',
]);

export function isInterest(field: string): boolean {
  return INTERESTS.has(field);
}

/**
 * A text cut where people part what they like, such as "café, samba" or one a line. Each entry
 * leads to its search; what is between them, or too long to search for, stays as typed.
 */
export function interestsIn(text: string): { text: string; href?: string }[] {
  return text
    .split(/([,;\n]+\s*)/)
    .filter(Boolean)
    .map((part) => {
      const words = part.trim();
      const searchable = /[\p{L}\p{N}]/u.test(words) && words.length <= MAX_QUERY_LENGTH;
      return searchable
        ? { text: part, href: searchLink({ words, tab: 'all', page: 1, filters: {} }) }
        : { text: part };
    });
}
