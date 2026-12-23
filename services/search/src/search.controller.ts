import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { DIRECTORY_PAGE } from '@orkult/contracts/app-rules';
import type { Calls } from '@orkult/contracts/calls';
import { CATEGORIES } from '@orkult/contracts/community-rules';
import { countries } from '@orkult/contracts/people-rules';
import { LANGUAGES } from '@orkult/contracts/profile-fields';
import {
  type SearchAppsRequest,
  type SearchAppsResponse,
  type SearchRequest,
  type SearchResponse,
  type SearchServer,
  Tab,
} from '@orkult/contracts/search';
import {
  LAST_PAGE,
  MAX_QUERY_LENGTH,
  MOST_RESULTS,
  OLDEST_AGE,
  SEARCHABLE_RELATIONSHIPS,
  searchableAnswers,
  YOUNGEST_AGE,
} from '@orkult/contracts/search-rules';
import { check, databaseId } from '@orkult/service-kit';
import { z } from 'zod';
import { SearchService } from './searching/search.service.js';

const age = z.number().int().min(YOUNGEST_AGE).max(OLDEST_AGE).optional();
const searchRequest = z.object({
  viewerId: databaseId,
  query: z.string().trim().min(1).max(MAX_QUERY_LENGTH),
  tab: z.union([
    z.literal(Tab.TAB_ALL),
    z.literal(Tab.TAB_PEOPLE),
    z.literal(Tab.TAB_COMMUNITIES),
    z.literal(Tab.TAB_TOPICS),
  ]),
  page: z.number().int().min(1).max(LAST_PAGE),
  filters: z
    .object({
      country: z.enum(countries).optional(),
      language: z.enum(LANGUAGES).optional(),
      gender: z.enum(['female', 'male']).optional(),
      minAge: age,
      maxAge: age,
      relationship: z.enum(SEARCHABLE_RELATIONSHIPS).optional(),
      children: z.enum(searchableAnswers('children')).optional(),
      sexualOrientation: z.enum(searchableAnswers('sexualOrientation')).optional(),
      category: z.enum(CATEGORIES).optional(),
    })
    .refine(
      ({ minAge, maxAge }) => minAge === undefined || maxAge === undefined || minAge <= maxAge,
      'the youngest age is past the oldest',
    )
    .default({}),
  hideUnsafe: z.boolean(),
  communityId: databaseId.optional(),
});

const searchAppsRequest = z.object({
  query: z.string().trim().min(1).max(MAX_QUERY_LENGTH),
  page: z
    .number()
    .int()
    .min(1)
    .max(Math.ceil(MOST_RESULTS / DIRECTORY_PAGE)),
});

/** Receives the gRPC calls of Busca, refuses the malformed ones and hands the rest over. */
@Controller()
export class SearchController implements Calls<SearchServer> {
  constructor(private readonly searching: SearchService) {}

  @GrpcMethod('Search', 'search')
  async search(request: SearchRequest): Promise<SearchResponse> {
    const { viewerId, query, tab, page, filters, hideUnsafe, communityId } = check(
      searchRequest,
      request,
    );
    return communityId === undefined
      ? this.searching.search(viewerId, query, tab, page, filters, hideUnsafe)
      : this.searching.searchCommunity(viewerId, query, communityId, page, hideUnsafe);
  }

  @GrpcMethod('Search', 'searchApps')
  async searchApps(request: SearchAppsRequest): Promise<SearchAppsResponse> {
    const { query, page } = check(searchAppsRequest, request);
    return this.searching.searchApps(query, page);
  }
}
