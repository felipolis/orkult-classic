import { Injectable } from '@nestjs/common';
import type { Types } from '@opensearch-project/opensearch';
import { DIRECTORY_PAGE } from '@orkult/contracts/app-rules';
import {
  Closeness,
  type Filters,
  type Result,
  type SearchAppsResponse,
  type SearchResponse,
  Tab,
} from '@orkult/contracts/search';
import { MOST_RESULTS, RESULTS_PER_PAGE } from '@orkult/contracts/search-rules';
import { CommunitiesClient } from '../clients/communities.client.js';
import { FriendsClient } from '../clients/friends.client.js';
import type { SiteKind } from '../indexes/kinds.js';
import { OpenSearch } from '../opensearch/opensearch.module.js';
import { appQueryOf, filtersOf, type Place, queryOf, suggestionOf } from './queries.js';

/** The first people found that Amigos is asked about, to put friends and their friends first. */
const FRIENDS_WINDOW = 192;
/** Fewer results than this, and the search offers the words written another way. */
const SUGGEST_BELOW = 3;
const EXCERPT_LENGTH = 200;
const FACETS = 20;

const TAB_KINDS: Record<Exclude<Tab, Tab.TAB_UNSPECIFIED | Tab.UNRECOGNIZED>, SiteKind[]> = {
  [Tab.TAB_ALL]: ['people', 'communities', 'topics'],
  [Tab.TAB_PEOPLE]: ['people'],
  [Tab.TAB_COMMUNITIES]: ['communities'],
  [Tab.TAB_TOPICS]: ['topics'],
};

type Hit = { _id: string; _source: Record<string, unknown> };
type Bucket = { key: string };
/** How many of a kind there are, and their countries and languages. */
type Summary = {
  kind: SiteKind;
  total: number;
  more: boolean;
  countries: string[];
  languages: string[];
};

/** One search, from the words to the page of results. */
class Searching {
  private window?: Promise<{ id: string; hit: Hit; closeness: Closeness }[]>;

  constructor(
    private readonly openSearch: OpenSearch,
    private readonly friends: FriendsClient,
    private readonly viewerId: string,
    private readonly words: string,
    private readonly filters: Map<SiteKind, Record<string, unknown>[]>,
    private readonly place: Place,
  ) {}

  async summary(kind: SiteKind): Promise<Summary> {
    const { body } = await this.openSearch.client.search({
      index: kind,
      body: {
        size: 0,
        track_total_hits: MOST_RESULTS,
        query: this.query(kind),
        aggs:
          kind === 'topics'
            ? {}
            : {
                countries: valuesOf('country'),
                languages: valuesOf(kind === 'people' ? 'languages' : 'language'),
              },
      },
    });
    const keys = (name: string) =>
      ((body.aggregations?.[name] as { buckets: Bucket[] } | undefined)?.buckets ?? []).map(
        ({ key }) => key,
      );
    const { value, relation } = body.hits.total as { value: number; relation: string };
    return {
      kind,
      total: Math.min(value, MOST_RESULTS),
      more: relation === 'gte',
      countries: keys('countries'),
      languages: keys('languages'),
    };
  }

  /** Some results of a kind, from the offset in its own order. */
  async slice(kind: SiteKind, offset: number, size: number): Promise<Result[]> {
    if (kind !== 'people') {
      return (await this.hits(kind, offset, size)).map((hit) => resultOf(kind, hit));
    }
    const window = offset < FRIENDS_WINDOW ? await this.friendsFirst() : undefined;
    const fromWindow = window?.slice(offset, offset + size) ?? [];
    const rest = size - fromWindow.length;
    // Past the window, in the order of OpenSearch; a window not full already had everyone.
    const beyond =
      rest > 0 && (!window || window.length === FRIENDS_WINDOW)
        ? await this.hits(kind, Math.max(offset, FRIENDS_WINDOW), rest)
        : [];
    const closeness = await this.friends.closeness(
      this.viewerId,
      beyond.map(({ _id }) => _id),
    );
    return [
      ...fromWindow.map(({ hit, closeness: near }) => personOf(hit, near)),
      ...beyond.map((hit) => personOf(hit, closeness.get(hit._id) ?? Closeness.CLOSENESS_NONE)),
    ];
  }

  /** Whether any friend, or friend of a friend, is among the people found. */
  async friendFound(): Promise<boolean> {
    return (await this.friendsFirst()).some(
      ({ closeness }) => closeness !== Closeness.CLOSENESS_NONE,
    );
  }

  async suggestion(): Promise<string | undefined> {
    const { body } = await this.openSearch.client.search({
      index: 'people,communities,topics',
      body: { size: 0, suggest: suggestionOf(this.words) },
    });
    const [entry] = (body.suggest?.again ?? []) as { options: { text: string }[] }[];
    const typed = fold(this.words);
    return entry?.options.find(({ text }) => text !== typed)?.text;
  }

  /** The first people found, friends first, then their friends, each group in its own order. */
  private friendsFirst() {
    this.window ??= (async () => {
      const hits = await this.hits('people', 0, FRIENDS_WINDOW);
      const closeness = await this.friends.closeness(
        this.viewerId,
        hits.map(({ _id }) => _id),
      );
      return hits
        .map((hit) => ({
          id: hit._id,
          hit,
          closeness: closeness.get(hit._id) ?? Closeness.CLOSENESS_NONE,
        }))
        .sort((one, other) => other.closeness - one.closeness);
    })();
    return this.window;
  }

  private async hits(kind: SiteKind, from: number, size: number): Promise<Hit[]> {
    if (size <= 0 || from >= MOST_RESULTS) return [];
    const { body } = await this.openSearch.client.search({
      index: kind,
      body: {
        from,
        size: Math.min(size, MOST_RESULTS - from),
        track_total_hits: false,
        query: this.query(kind),
        // The same score keeps the same order from one page to the next.
        sort: ['_score', { _id: 'asc' }],
      },
    });
    return body.hits.hits as Hit[];
  }

  private query(kind: SiteKind) {
    return queryOf(kind, this.words, this.filters.get(kind) ?? [], this.place);
  }
}

/**
 * The most frequent values of a field. The client's types leave out "field" of a terms
 * aggregation, which OpenSearch requires; the shape here is the one of its documentation.
 */
function valuesOf(field: string): Types.Common_Aggregations.AggregationContainer {
  return { terms: { field, size: FACETS } } as Types.Common_Aggregations.AggregationContainer;
}

/** The words as the indexes keep them, to tell a suggestion that only changed accents. */
function fold(words: string): string {
  return words
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

function excerpt(text: unknown): string {
  const plain = typeof text === 'string' ? text : '';
  return plain.length > EXCERPT_LENGTH ? `${plain.slice(0, EXCERPT_LENGTH).trimEnd()}…` : plain;
}

function personOf({ _id, _source: source }: Hit, closeness: Closeness): Result {
  return {
    result: {
      $case: 'person',
      value: {
        userId: _id,
        city: source.city as string | undefined,
        state: source.state as string | undefined,
        country: source.country as string | undefined,
        closeness,
      },
    },
  };
}

function resultOf(kind: Exclude<SiteKind, 'people'>, { _id, _source: source }: Hit): Result {
  if (kind === 'communities') {
    return {
      result: {
        $case: 'community',
        value: {
          communityId: _id,
          category: source.category as string,
          country: source.country as string,
          excerpt: excerpt(source.description),
        },
      },
    };
  }
  return {
    result: {
      $case: 'topic',
      value: {
        topicId: _id,
        communityId: source.community_id as string,
        title: source.title as string,
        excerpt: excerpt(source.text),
        postCount: source.post_count as number,
        lastPostAt: Number(source.last_post_at),
      },
    },
  };
}

/** For whoever keeps the safety filter on: what the staff marked unsafe stays out. */
const SAFE_ONLY = { bool: { must_not: { term: { unsafe: true } } } };

@Injectable()
export class SearchService {
  constructor(
    private readonly openSearch: OpenSearch,
    private readonly friends: FriendsClient,
    private readonly communities: CommunitiesClient,
  ) {}

  /**
   * "pesquisar nesta comunidade": its topics, for whoever reads its forum, those of members only
   * too. No other way to write the words is offered: it would come from what others see.
   */
  async searchCommunity(
    viewerId: string,
    words: string,
    communityId: string,
    page: number,
    hideUnsafe: boolean,
  ): Promise<SearchResponse> {
    if (!(await this.communities.seesForum(viewerId, communityId))) {
      return { results: [], total: 0, more: false, countries: [], languages: [] };
    }
    const here = { term: { community_id: { value: communityId } } };
    const searching = new Searching(
      this.openSearch,
      this.friends,
      viewerId,
      words,
      new Map([['topics', hideUnsafe ? [here, SAFE_ONLY] : [here]]]),
      {},
    );
    const [{ total, more }, results] = await Promise.all([
      searching.summary('topics'),
      searching.slice('topics', (page - 1) * RESULTS_PER_PAGE, RESULTS_PER_PAGE),
    ]);
    return { results, total, more, countries: [], languages: [] };
  }

  async search(
    viewerId: string,
    words: string,
    tab: keyof typeof TAB_KINDS,
    page: number,
    filters: Filters,
    hideUnsafe: boolean,
  ): Promise<SearchResponse> {
    const thisYear = new Date().getUTCFullYear();
    const filtering = new Map<SiteKind, Record<string, unknown>[]>();
    for (const kind of TAB_KINDS[tab]) {
      const clauses = filtersOf(kind, filters, thisYear);
      if (clauses) filtering.set(kind, hideUnsafe ? [...clauses, SAFE_ONLY] : clauses);
    }
    const searching = new Searching(
      this.openSearch,
      this.friends,
      viewerId,
      words,
      filtering,
      await this.placeOf(viewerId),
    );

    const summaries = await Promise.all(
      [...filtering.keys()].map((kind) => searching.summary(kind)),
    );
    const order = await this.orderOf(searching, summaries);

    // The kinds one after another, as one list: the page takes its twelve where they fall.
    let offset = (page - 1) * RESULTS_PER_PAGE;
    const results: Result[] = [];
    for (const { kind, total } of order) {
      const wanted = RESULTS_PER_PAGE - results.length;
      if (wanted <= 0) break;
      if (offset >= total) {
        offset -= total;
        continue;
      }
      results.push(...(await searching.slice(kind, offset, Math.min(wanted, total - offset))));
      offset = 0;
    }

    const sum = summaries.reduce((all, { total }) => all + total, 0);
    const total = Math.min(sum, MOST_RESULTS);
    return {
      results,
      total,
      more: sum > MOST_RESULTS || summaries.some(({ more }) => more),
      suggestion: total < SUGGEST_BELOW ? await searching.suggestion() : undefined,
      countries: [...new Set(summaries.flatMap(({ countries }) => countries))],
      languages: [...new Set(summaries.flatMap(({ languages }) => languages))],
    };
  }

  /** "pesquisar aplicativos": a page of the directory, the likeliest first. */
  async searchApps(words: string, page: number): Promise<SearchAppsResponse> {
    const from = (page - 1) * DIRECTORY_PAGE;
    if (from >= MOST_RESULTS) return { appIds: [], total: 0, more: false };
    const { body } = await this.openSearch.client.search({
      index: 'apps',
      body: {
        from,
        size: Math.min(DIRECTORY_PAGE, MOST_RESULTS - from),
        track_total_hits: MOST_RESULTS,
        _source: false,
        query: appQueryOf(words),
        sort: ['_score', { _id: 'asc' }],
      },
    });
    const { value, relation } = body.hits.total as { value: number; relation: string };
    return {
      appIds: body.hits.hits.flatMap(({ _id }) => (_id ? [_id] : [])),
      total: Math.min(value, MOST_RESULTS),
      more: relation === 'gte',
    };
  }

  /**
   * In "todos os resultados", people come first when a friend or a friend of one is among them:
   * whom one knows is whom one looks for. Otherwise communities first; topics always last.
   */
  private async orderOf(searching: Searching, summaries: Summary[]): Promise<Summary[]> {
    const of = (kind: SiteKind) => summaries.filter((summary) => summary.kind === kind);
    const people = of('people');
    const peopleFirst = people.some(({ total }) => total > 0) && (await searching.friendFound());
    return peopleFirst
      ? [...people, ...of('communities'), ...of('topics')]
      : [...of('communities'), ...people, ...of('topics')];
  }

  /** Where the viewer lives, if everyone may see it. */
  private async placeOf(viewerId: string): Promise<Place> {
    const { body } = await this.openSearch.client.get(
      { index: 'people', id: viewerId },
      { ignore: [404] },
    );
    const source = (body as { _source?: Place & { gone?: boolean } })._source;
    if (!source || source.gone) return {};
    return { city: source.city, state: source.state, country: source.country };
  }
}
