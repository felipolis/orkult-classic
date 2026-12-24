import { randomUUID } from 'node:crypto';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  type FriendsServer,
  FriendsService,
  PendingRequest,
  Relation,
} from '@orkult/contracts/friends';
import { liveChannel } from '@orkult/contracts/live';
import { type MediaServer, MediaService } from '@orkult/contracts/media';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { type QuestionsServer, QuestionsService } from '@orkult/contracts/questions';
import { type Content, Report } from '@orkult/contracts/reports';
import { type ScrapsServer, ScrapsService } from '@orkult/contracts/scraps';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { type TestimonialsServer, TestimonialsService } from '@orkult/contracts/testimonials';
import { TestimonialsEvent } from '@orkult/contracts/testimonials-events';
import {
  Cassandra,
  CassandraModule,
  migrateCassandra,
  PostgresModule,
  runService,
} from '@orkult/service-kit';
import {
  freePort,
  startCassandra,
  startContainer,
  startFakeService,
  startKafka,
  startPostgres,
  watchOutbox,
} from '@orkult/test-kit';
import { types } from 'cassandra-driver';
import { createClient } from 'redis';
import { ScrapsModule } from '../../src/scraps.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;

/**
 * The real service, with a Cassandra, a Redis and a Kafka of its own. Perfil, Amigos and Mídia
 * are played by the test, from who has a profile, who is whose friend and who ignores whom, and
 * whose photos for scraps there are.
 */
export async function startScraps() {
  const withProfile = new Set<string>();
  const friendships = new Set<string>();
  /** Pairs with a friend in common, without being friends. */
  const throughFriends = new Set<string>();
  const ignores = new Set<string>();
  /** Photo id → its author, as Mídia keeps the albums of scraps. */
  const scrapPhotos = new Map<string, string>();
  /** Who writes which word in what they like. */
  const interests = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join(':');

  const [cassandra, postgres, redis, kafka, fakeProfiles, fakeFriends, fakeMedia] =
    await Promise.all([
      startCassandra(),
      startPostgres(),
      startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
      startKafka('accounts', 'accounts.erasures', 'scraps', 'reports', 'moderation'),
      startFakeService<ProfilesServer>(ProfilesService, {
        getCards: async ({ userIds }) => ({
          cards: userIds
            .filter((id) => withProfile.has(id))
            .map((userId) => ({ userId, firstName: 'Pessoa', lastName: userId, unsafe: false })),
        }),
        interestedIn: async ({ userIds, words }) => ({
          userIds: userIds.filter((id) => words.some((word) => interests.has(`${id}:${word}`))),
        }),
      }),
      startFakeService<FriendsServer>(FriendsService, {
        getRelation: async ({ viewerId, ownerId }) => ({
          relation:
            viewerId === ownerId
              ? Relation.RELATION_SELF
              : friendships.has(pair(viewerId, ownerId))
                ? Relation.RELATION_FRIEND
                : throughFriends.has(pair(viewerId, ownerId))
                  ? Relation.RELATION_FRIEND_OF_FRIEND
                  : Relation.RELATION_NONE,
          ownerIgnoresViewer: ignores.has(`${ownerId}:${viewerId}`),
          viewerIgnoresOwner: ignores.has(`${viewerId}:${ownerId}`),
          bookmarked: false,
          needsEmail: false,
          pending: PendingRequest.PENDING_REQUEST_NONE,
        }),
        allFriends: async ({ userId }) => ({
          userIds: [...withProfile].filter((id) => friendships.has(pair(userId, id))),
        }),
        closeFriends: async ({ userId, among }) => ({
          userIds: among.filter(
            (id) =>
              friendships.has(pair(userId, id)) &&
              !ignores.has(`${userId}:${id}`) &&
              !ignores.has(`${id}:${userId}`),
          ),
        }),
      }),
      startFakeService<MediaServer>(MediaService, {
        claimScrapPhoto: async ({ authorId, photoId }) => ({
          claimed: scrapPhotos.get(photoId) === authorId,
        }),
      }),
    ]);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'scraps',
    CASSANDRA_COPIES: '1',
    DATABASE_URL: postgres.url,
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    KAFKA_BROKERS: kafka.address,
    FRIENDS_ADDRESS: fakeFriends.address,
    PROFILES_ADDRESS: fakeProfiles.address,
    MEDIA_ADDRESS: fakeMedia.address,
    GRPC_ADDRESS: address,
  });
  await migrateCassandra('migrations/cassandra');
  const announced = await kafka.watch('scraps');
  const reports = await kafka.watch('reports');

  const outbox = await watchOutbox(postgres.pool);

  const service = await runService(
    ScrapsModule,
    [ScrapsService, TestimonialsService, QuestionsService],
    [CassandraModule, PostgresModule],
  );
  const scraps = connectTo<ScrapsServer>(ScrapsService, address, DEADLINE_MS);
  const testimonials = connectTo<TestimonialsServer>(TestimonialsService, address, DEADLINE_MS);
  const questions = connectTo<QuestionsServer>(QuestionsService, address, DEADLINE_MS);
  let lastId = 2_000;
  const live = createClient({ url: process.env.REDIS_URL });
  await live.connect();

  return {
    service,
    kafka,
    redis,
    ...scraps.calls,
    testimonials: testimonials.calls,
    questions: questions.calls,
    database: postgres.pool,

    /** How many live notices the person's open pages were sent. */
    async liveNotices(userId: string): Promise<number> {
      return live.xLen(liveChannel(userId));
    },

    /** Someone with a profile. */
    newPerson(): string {
      lastId += 1;
      const id = String(lastId);
      withProfile.add(id);
      return id;
    },
    befriend(a: string, b: string) {
      friendships.add(pair(a, b));
    },
    unfriend(a: string, b: string) {
      friendships.delete(pair(a, b));
    },
    likes(userId: string, word: string) {
      interests.add(`${userId}:${word}`);
    },
    /** Friends of friends: someone in common, without being friends. */
    introduce(a: string, b: string) {
      throughFriends.add(pair(a, b));
    },
    ignore(userId: string, ignoredId: string) {
      ignores.add(`${userId}:${ignoredId}`);
    },
    /** A photo the person sent for a scrap. */
    scrapPhoto(authorId: string): string {
      const photoId = randomUUID();
      scrapPhotos.set(photoId, authorId);
      return photoId;
    },

    /** Puts the page's counter 5 too high and the author's hidden count 3 too low. */
    async breakCounters(ownerId: string, authorId: string): Promise<void> {
      const { client } = service.get(Cassandra);
      await client.execute('UPDATE counts SET total = total + 5 WHERE owner_id = ?', [
        types.Long.fromString(ownerId),
      ]);
      await client.execute(
        'UPDATE hidden_counts SET total = total - 3 WHERE owner_id = ? AND author_id = ?',
        [types.Long.fromString(ownerId), types.Long.fromString(authorId)],
      );
    },

    /** As Contas announces it. Perfil takes the profile away too. */
    async deleteAccount(userId: string): Promise<void> {
      withProfile.delete(userId);
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    /** What reached the topic "scraps" since the last time, with the key and id of each. */
    announced() {
      return announced().map(({ key, id, value }) => ({
        key,
        id,
        event: ScrapsEvent.decode(value).event,
      }));
    },

    /** The reports sent to the staff since the last time. */
    reports() {
      return reports().map(({ key, id, value }) => ({ key, id, report: Report.decode(value) }));
    },

    /** As Moderação announces that the staff removed a scrap. */
    async removedByStaff(content: Content): Promise<void> {
      await kafka.send(
        'moderation',
        ModerationEvent.encode({ event: { $case: 'removed', value: { content } } }).finish(),
      );
    },

    /** What Recados announced about testimonials since the last time. */
    async announcedTestimonials() {
      return (await outbox())
        .filter(({ topic }) => topic === 'testimonials')
        .map(({ key, payload }) => ({ key, event: TestimonialsEvent.decode(payload).event }));
    },

    async stop() {
      scraps.close();
      testimonials.close();
      questions.close();
      live.destroy();
      await service.close();
      await Promise.all([
        cassandra.stop(),
        postgres.stop(),
        redis.stop(),
        kafka.stop(),
        fakeProfiles.stop(),
        fakeFriends.stop(),
      ]);
    },
  };
}

export type TestScraps = Awaited<ReturnType<typeof startScraps>>;
