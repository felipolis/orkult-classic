import { AccountEvent } from '@orkult/contracts/accounts-events';
import { type AppsServer, AppsService } from '@orkult/contracts/apps';
import { type AppListed, AppsAnnouncement } from '@orkult/contracts/apps-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  type CommunitiesServer,
  CommunitiesService,
  Standing,
} from '@orkult/contracts/communities';
import {
  CommunityEvent,
  type CommunitySearchable,
  type TopicSearchable,
} from '@orkult/contracts/communities-events';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { ProfileEvent, type ProfileSearchable } from '@orkult/contracts/profiles-events';
import { type SearchServer, SearchService } from '@orkult/contracts/search';
import { runService } from '@orkult/service-kit';
import { freePort, startFakeService, startKafka, startOpenSearch } from '@orkult/test-kit';
import type { Kind } from '../../src/indexes/kinds.js';
import { rebuild } from '../../src/indexes/rebuild.js';
import { connectToOpenSearch, OpenSearchModule } from '../../src/opensearch/opensearch.module.js';
import { SearchModule } from '../../src/search.module.js';
import { Sources } from '../../src/sources/sources.js';

const DEADLINE_MS = 10_000;
const INDEXED_WITHIN_MS = 20_000;
/** Small, so building the index of apps again goes through several pages. */
const APPS_PAGE = 2;

/** Ids grow as Postgres gives them, so the pages for building an index again go in order. */
const byId = (one: { id: string }, other: { id: string }) =>
  BigInt(one.id) < BigInt(other.id) ? -1 : 1;
const after = <Row>(rows: Map<string, Row>, id: string, limit: number) =>
  [...rows.entries()]
    .map(([key, row]) => ({ id: key, row }))
    .filter(({ id: key }) => !id || BigInt(key) > BigInt(id))
    .sort(byId)
    .slice(0, limit)
    .map(({ row }) => row);

/**
 * The real service, with its own OpenSearch and Kafka. Perfil, Comunidades, Apps and Amigos are
 * played by the test, from what it last announced: their rows are what an index is built again from.
 */
export async function startSearch() {
  const profiles = new Map<string, ProfileSearchable>();
  const communities = new Map<string, CommunitySearchable>();
  const topics = new Map<string, TopicSearchable>();
  const apps = new Map<string, AppListed>();
  const friendsOf = new Map<string, { friends: Set<string>; theirs: Set<string> }>();
  /** Who may read the forum of each community. */
  const readers = new Map<string, Set<string>>();
  let friendsDown = false;
  let version = 0;
  let lastId = 7_000;

  const [openSearch, kafka, fakeProfiles, fakeCommunities, fakeFriends, appsService] =
    await Promise.all([
      startOpenSearch(),
      startKafka('accounts', 'accounts.erasures', 'profiles', 'communities', 'apps'),
      startFakeService<ProfilesServer>(ProfilesService, {
        listSearchable: async ({ afterUserId, limit }) => ({
          profiles: after(profiles, afterUserId, limit),
        }),
      }),
      startFakeService<CommunitiesServer>(CommunitiesService, {
        getCommunity: async ({ communityId, viewerId = '' }) => ({
          standing: Standing.STANDING_OUTSIDE,
          seesContent: readers.get(communityId)?.has(viewerId) ?? false,
          offered: false,
          waitingRequests: 0,
        }),
        listSearchableCommunities: async ({ afterId, limit }) => ({
          communities: after(communities, afterId, limit),
        }),
        // Topic ids are uuids in Comunidades; here numbers, so they sort the same way.
        listSearchableTopics: async ({ afterId, limit }) => ({
          topics: after(topics, afterId, limit),
        }),
      }),
      startFakeService<FriendsServer>(FriendsService, {
        relationsAmong: async ({ viewerId, userIds }) => {
          if (friendsDown) throw new Error('Amigos is down');
          const { friends, theirs } = friendsOf.get(viewerId) ?? {
            friends: new Set(),
            theirs: new Set(),
          };
          return {
            friendIds: userIds.filter((id) => friends.has(id)),
            friendOfFriendIds: userIds.filter((id) => theirs.has(id) && !friends.has(id)),
          };
        },
      }),
      startFakeService<AppsServer>(AppsService, {
        listApprovedApps: async ({ after: afterId }) => {
          const page = after(apps, afterId, APPS_PAGE + 1);
          return {
            apps: page.slice(0, APPS_PAGE),
            next: page.length > APPS_PAGE ? (page[APPS_PAGE - 1]?.appId ?? '') : '',
          };
        },
      }),
    ]);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    GRPC_ADDRESS: address,
    OPENSEARCH_URL: openSearch.url,
    KAFKA_BROKERS: kafka.address,
    PROFILES_ADDRESS: fakeProfiles.address,
    COMMUNITIES_ADDRESS: fakeCommunities.address,
    FRIENDS_ADDRESS: fakeFriends.address,
    APPS_ADDRESS: appsService.address,
  });
  const client = connectToOpenSearch();
  const service = await runService(SearchModule, [SearchService], [OpenSearchModule]);
  const search = connectTo<SearchServer>(SearchService, address, DEADLINE_MS);

  /** Until the document has this version, or is gone; then searches see it. */
  async function indexed(kind: Kind, id: string, expected: number): Promise<void> {
    const until = Date.now() + INDEXED_WITHIN_MS;
    while (Date.now() < until) {
      const { body } = await client.get({ index: kind, id }, { ignore: [404] }).catch(() => ({
        body: {},
      }));
      if ((body as { _version?: number })._version === expected) {
        await client.indices.refresh({ index: kind });
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`${kind}/${id} never reached version ${expected}`);
  }

  const testSearch = {
    ...search.calls,
    client,
    openSearch,

    newId(): string {
      lastId += 1;
      return String(lastId);
    },

    /** Perfil announces a profile, with a version above all before it, and it is indexed. */
    async profile(changes: Partial<ProfileSearchable> & { userId?: string } = {}) {
      version += 1;
      const profile: ProfileSearchable = {
        userId: testSearch.newId(),
        firstName: 'Ana',
        lastName: 'Souza',
        gender: 'female',
        languages: [],
        unsafe: false,
        ...changes,
        version,
      };
      profiles.set(profile.userId, profile);
      await kafka.send(
        'profiles',
        ProfileEvent.encode({ event: { $case: 'searchable', value: profile } }).finish(),
        undefined,
        profile.userId,
      );
      await indexed('people', profile.userId, version);
      return profile;
    },

    /** An old copy, arriving late: it must change nothing. */
    async lateProfile(profile: ProfileSearchable) {
      await kafka.send(
        'profiles',
        ProfileEvent.encode({ event: { $case: 'searchable', value: profile } }).finish(),
        undefined,
        profile.userId,
      );
    },

    /** Contas says they left; Perfil may not have erased them yet. */
    async deleteAccount(userId: string, { erasedByPerfil = true } = {}) {
      if (erasedByPerfil) profiles.delete(userId);
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
      await indexed('people', userId, 2 ** 62);
    },

    async community(changes: Partial<CommunitySearchable> = {}) {
      version += 1;
      const community: CommunitySearchable = {
        communityId: testSearch.newId(),
        name: 'Eu adoro pão de queijo',
        description: 'Para quem não vive sem.',
        category: 'food_drink_wine',
        language: 'pt-BR',
        country: 'BR',
        memberCount: 1,
        unsafe: false,
        ...changes,
        version,
      };
      communities.set(community.communityId, community);
      await testSearch.communitySays(community.communityId, {
        $case: 'community',
        value: community,
      });
      await indexed('communities', community.communityId, version);
      return community;
    },

    async communityGone(communityId: string) {
      communities.delete(communityId);
      await testSearch.communitySays(communityId, {
        $case: 'communityGone',
        value: { communityId },
      });
      await indexed('communities', communityId, 2 ** 62);
    },

    /** A topic new, or told again with these changes and a new version. */
    async topic(communityId: string, changes: Partial<TopicSearchable> = {}) {
      version += 1;
      const topic: TopicSearchable = {
        topicId: testSearch.newId(),
        communityId,
        title: 'Qual o melhor?',
        text: 'O de Minas, claro.',
        postCount: 1,
        lastPostAt: Date.now(),
        shown: true,
        unsafe: false,
        ...changes,
        version,
      };
      topics.set(topic.topicId, topic);
      await testSearch.communitySays(communityId, { $case: 'topic', value: topic });
      await indexed('topics', topic.topicId, version);
      return topic;
    },

    /** A copy told before, arriving only now. */
    async lateTopic(topic: TopicSearchable) {
      await testSearch.communitySays(topic.communityId, { $case: 'topic', value: topic });
    },

    async topicGone(topic: TopicSearchable) {
      topics.delete(topic.topicId);
      await testSearch.communitySays(topic.communityId, {
        $case: 'topicGone',
        value: { topicId: topic.topicId, communityId: topic.communityId },
      });
      await indexed('topics', topic.topicId, 2 ** 62);
    },

    async communitySays(communityId: string, event: NonNullable<CommunityEvent['event']>) {
      await kafka.send(
        'communities',
        CommunityEvent.encode({ event }).finish(),
        undefined,
        communityId,
      );
    },

    /** Apps tells an app entered the directory, or changed in it. */
    async app(changes: Partial<AppListed> = {}) {
      version += 1;
      const app: AppListed = {
        appId: testSearch.newId(),
        title: 'Pipoca',
        author: 'Marble Jar',
        description: 'Anote os filmes que você viu.',
        thumbnailUrl: '',
        ...changes,
        version,
      };
      apps.set(app.appId, app);
      await testSearch.appsSay(app.appId, { $case: 'listed', value: app });
      await indexed('apps', app.appId, version);
      return app;
    },

    async appGone(appId: string) {
      apps.delete(appId);
      await testSearch.appsSay(appId, { $case: 'unlisted', value: { appId } });
      await indexed('apps', appId, 2 ** 62);
    },

    async appsSay(appId: string, announcement: NonNullable<AppsAnnouncement['announcement']>) {
      await kafka.send(
        'apps',
        AppsAnnouncement.encode({ announcement }).finish(),
        undefined,
        appId,
      );
    },

    /** Searches see every write made so far. */
    async refresh() {
      await client.indices.refresh({ index: 'people,communities,topics,apps' });
    },

    befriend(viewerId: string, friends: string[], theirs: string[] = []) {
      friendsOf.set(viewerId, { friends: new Set(friends), theirs: new Set(theirs) });
    },

    mayRead(communityId: string, viewerId: string) {
      readers.set(communityId, (readers.get(communityId) ?? new Set<string>()).add(viewerId));
    },

    friendsAreDown(down: boolean) {
      friendsDown = down;
    },

    /** "pnpm rebuild", without the wait for other Busca: here there is only one. */
    async rebuild(kind: Kind) {
      const sources = Sources.fromSettings();
      try {
        return await rebuild(client, sources, kind, () => {}, 0);
      } finally {
        sources.close();
      }
    },

    async stop() {
      search.close();
      await service.close();
      await client.close();
      await Promise.all([
        kafka.stop(),
        openSearch.stop(),
        fakeProfiles.stop(),
        fakeCommunities.stop(),
        fakeFriends.stop(),
        appsService.stop(),
      ]);
    },
  };

  // The indexes are built on starting; until then, nothing is written.
  const until = Date.now() + 60_000;
  while (
    (await client.indices.existsAlias({ name: 'apps' }).catch(() => ({ body: false }))).body !==
    true
  ) {
    if (Date.now() > until) throw new Error('The indexes were never built');
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  return testSearch;
}

export type TestSearch = Awaited<ReturnType<typeof startSearch>>;
