import 'server-only';
import { type SearchServer, SearchService } from '@orkult/contracts/search';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Busca service: people, communities and topics found by their words. */
export const search = lazyService<SearchServer>(SearchService, () => readSettings().SEARCH_ADDRESS);
