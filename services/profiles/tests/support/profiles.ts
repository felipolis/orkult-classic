import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService, Relation } from '@orkult/contracts/friends';
import { FriendsEvent } from '@orkult/contracts/friends-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { CrushEvent, ProfileEvent } from '@orkult/contracts/profiles-events';
import { Report } from '@orkult/contracts/reports';
import { CassandraModule, migrateCassandra, PostgresModule, runService } from '@orkult/service-kit';
import {
  freePort,
  startCassandra,
  startContainer,
  startFakeService,
  startKafka,
  startNominatim,
  startPostgres,
  startSeaweedfs,
  watchOutbox,
} from '@orkult/test-kit';
import { vi } from 'vitest';
import { ProfilesModule } from '../../src/profiles.module.js';

const DEADLINE_MS = 20_000;
const REDIS_PORT = 6379;
/** The only port of this machine Perfil reads feeds from in the tests. */
export const FEEDS_TEST_PORT = 4796;

/**
 * The real service, with a Postgres, a Cassandra, a Kafka and a SeaweedFS of its own, and Amigos
 * played by the test.
 */
export async function startProfiles() {
  let relation = Relation.RELATION_NONE;
  let amigosDown = false;
  /** "ignorer>ignored" pairs. */
  const ignoring = new Set<string>();
  /** Each person's friends, for the birthdays. */
  const friendsOf = new Map<string, string[]>();
  const [postgres, cassandra, redis, kafka, photos, nominatim, fakeFriends] = await Promise.all([
    startPostgres(),
    startCassandra(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka('accounts', 'accounts.erasures', 'friends', 'moderation'),
    startSeaweedfs('photos'),
    startNominatim(),
    startFakeService<FriendsServer>(FriendsService, {
      getRelation: async ({ viewerId, ownerId }) => {
        if (amigosDown) throw new Error('Amigos is down');
        return {
          relation,
          ownerIgnoresViewer: ignoring.has(`${ownerId}>${viewerId}`),
          viewerIgnoresOwner: ignoring.has(`${viewerId}>${ownerId}`),
          bookmarked: false,
          needsEmail: false,
          pending: 0,
        };
      },
      allFriends: async ({ userId }) => ({ userIds: friendsOf.get(userId) ?? [] }),
    }),
  ]);
  const database = postgres.pool;
  const outbox = await watchOutbox(database);
  // Read once, each event waits here until a look of its own kind takes it.
  let waiting: ProfileEvent['event'][] = [];
  async function profileEvents(search: boolean): Promise<ProfileEvent['event'][]> {
    waiting.push(
      ...(await outbox())
        .filter(({ topic }) => topic === 'profiles')
        .map(({ payload }) => ProfileEvent.decode(payload).event),
    );
    const isSearch = (event: ProfileEvent['event']) => event?.$case === 'searchable';
    const taken = waiting.filter((event) => isSearch(event) === search);
    waiting = waiting.filter((event) => isSearch(event) !== search);
    return taken;
  }
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    DATABASE_URL: postgres.url,
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'profiles',
    CASSANDRA_COPIES: '1',
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    GEOCODING: 'on',
    NOMINATIM_URL: nominatim.url,
    KAFKA_BROKERS: kafka.address,
    S3_URL: photos.url,
    S3_ACCESS_KEY: photos.accessKey,
    S3_SECRET_KEY: photos.secretKey,
    FRIENDS_ADDRESS: fakeFriends.address,
    GRPC_ADDRESS: address,
    // The tests serve their feeds from this machine, on this port alone.
    FEEDS_INSIDE_ADDRESSES: `127.0.0.1:${FEEDS_TEST_PORT}`,
  });

  await migrateCassandra('migrations/cassandra');
  const service = await runService(
    ProfilesModule,
    [ProfilesService],
    [PostgresModule, CassandraModule],
  );
  const profiles = connectTo<ProfilesServer>(ProfilesService, address, DEADLINE_MS);

  return {
    database,
    service,
    fakeFriends,
    nominatim,
    ...profiles.calls,

    /** What Amigos answers from now on, whoever asks. */
    relationIs(next: Relation) {
      relation = next;
    },

    /** From now on Amigos says these are all the person's friends. */
    friendsAre(userId: string, friendIds: string[]) {
      friendsOf.set(userId, friendIds);
    },

    /** From now on Amigos says the first ignores the second. */
    ignores(ignorer: string, ignored: string) {
      ignoring.add(`${ignorer}>${ignored}`);
    },

    /** While down, Amigos answers every call with an error. */
    amigosDown(down: boolean) {
      amigosDown = down;
    },

    /** Reads a photo as a visitor does: without keys. */
    photo(path: string) {
      return fetch(`${photos.url}${path}`);
    },

    async deleteAccount(userId: string): Promise<void> {
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    /** As Contas announces that the staff removed the account. */
    async removeAccount(userId: string): Promise<void> {
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'removed', value: { userId } } }).finish(),
      );
    },

    /** As Moderação announces what the staff decided. */
    async staffSay(event: NonNullable<ModerationEvent['event']>): Promise<void> {
      await kafka.send('moderation', ModerationEvent.encode({ event }).finish());
    },

    /** The reports sent to the staff since the last look at the outbox. */
    async announcedReports() {
      return (await outbox())
        .filter(({ topic }) => topic === 'reports')
        .map(({ key, payload }) => ({ key, report: Report.decode(payload) }));
    },

    async friendsSay(event: NonNullable<FriendsEvent['event']>): Promise<void> {
      await kafka.send('friends', FriendsEvent.encode({ event }).finish());
    },

    /** What reached the topic "profiles" since the last look, but what goes to the search. */
    async announced() {
      return profileEvents(false);
    },

    /** What went to the search since the last look at the outbox, in order. */
    async searchable() {
      return (await profileEvents(true)).flatMap((event) =>
        event?.$case === 'searchable' ? [event.value] : [],
      );
    },

    /** What reached the topic "profiles.crushes" since the last look at the outbox. */
    async announcedCrushes() {
      return (await outbox())
        .filter(({ topic }) => topic === 'profiles.crushes')
        .map(({ payload }) => CrushEvent.decode(payload).event);
    },

    async stop() {
      profiles.close();
      await service.close();
      await Promise.all([
        postgres.stop(),
        cassandra.stop(),
        redis.stop(),
        nominatim.stop(),
        kafka.stop(),
        photos.stop(),
        fakeFriends.stop(),
      ]);
    },
  };
}

export type TestProfiles = Awaited<ReturnType<typeof startProfiles>>;

/** Waits for Perfil to read what Kafka delivered: slow on a busy machine, so generous. */
export function untilRead(check: () => Promise<void>): Promise<void> {
  return vi.waitFor(check, { timeout: 20_000, interval: 200 });
}
