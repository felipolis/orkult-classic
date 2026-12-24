import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import { type ChatServer, ChatService } from '@orkult/contracts/chat';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { FriendsEvent } from '@orkult/contracts/friends-events';
import { type LiveNotice, liveChannel } from '@orkult/contracts/live';
import { Report } from '@orkult/contracts/reports';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { CassandraModule, migrateCassandra, PostgresModule, runService } from '@orkult/service-kit';
import {
  freePort,
  startCassandra,
  startContainer,
  startFakeService,
  startKafka,
  startPostgres,
} from '@orkult/test-kit';
import { createClient } from 'redis';
import { ChatModule } from '../../src/chat.module.js';

const REDIS_PORT = 6379;

/** As many ids as asked for, each known to be there. */
type People<Count extends number, Ids extends string[] = []> = Ids['length'] extends Count
  ? Ids
  : People<Count, [...Ids, string]>;
const DEADLINE_MS = 20_000;

/**
 * The real service, with a Cassandra, a Postgres, a Redis and a Kafka of its own. Amigos is
 * played by the test, from who is whose friend, who ignores whom and who is a best friend.
 */
export async function startChat() {
  const friendships = new Set<string>();
  const ignores = new Set<string>();
  const bestFriends = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join(':');
  const friendsOf = (userId: string) =>
    [...friendships]
      .map((key) => key.split(':'))
      .filter((ids) => ids.includes(userId))
      .map(([a, b]) => (a === userId ? b : a) ?? '');
  const ignored = (a: string, b: string) => ignores.has(`${a}:${b}`) || ignores.has(`${b}:${a}`);
  let amigosAnswers = true;
  const unlessDown = <Answer>(answer: () => Answer): Promise<Answer> =>
    amigosAnswers ? Promise.resolve(answer()) : Promise.reject(new Error('Amigos is down'));

  const [cassandra, postgres, redis, kafka, fakeFriends] = await Promise.all([
    startCassandra(),
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka('accounts', 'accounts.erasures', 'friends', 'scraps', 'reports'),
    startFakeService<FriendsServer>(FriendsService, {
      allFriends: ({ userId }) => unlessDown(() => ({ userIds: friendsOf(userId) })),
      closeFriends: ({ userId, among }) =>
        unlessDown(() => ({
          userIds: among.filter((id) => friendships.has(pair(userId, id)) && !ignored(userId, id)),
        })),
      chatCandidates: ({ userId }) =>
        unlessDown(() => {
          const mine = new Set(friendsOf(userId));
          return {
            candidates: [...mine].map((friendId) => ({
              friendId,
              bestFriend: bestFriends.has(`${userId}:${friendId}`),
              friendsInCommon: friendsOf(friendId).filter((id) => mine.has(id)).length,
            })),
          };
        }),
    }),
  ]);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'chat',
    CASSANDRA_COPIES: '1',
    DATABASE_URL: postgres.url,
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    KAFKA_BROKERS: kafka.address,
    FRIENDS_ADDRESS: fakeFriends.address,
    GRPC_ADDRESS: address,
  });
  await migrateCassandra('migrations/cassandra');
  const reports = await kafka.watch('reports');

  const service = await runService(ChatModule, [ChatService], [CassandraModule, PostgresModule]);
  const chat = connectTo<ChatServer>(ChatService, address, DEADLINE_MS);
  const live = createClient({ url: process.env.REDIS_URL });
  await live.connect();
  let lastId = 3_000;

  return {
    service,
    ...chat.calls,
    database: postgres.pool,
    redis: live,

    newPerson(): string {
      lastId += 1;
      return String(lastId);
    },
    newPeople<Count extends number>(count: Count): People<Count> {
      return Array.from({ length: count }, () => this.newPerson()) as People<Count>;
    },
    /** People who are all friends of each other. */
    friends<Count extends number>(count: Count): People<Count> {
      const people = this.newPeople(count);
      const ids: string[] = people;
      for (const a of ids) for (const b of ids) if (a < b) friendships.add(pair(a, b));
      return people;
    },
    befriend(a: string, b: string) {
      friendships.add(pair(a, b));
    },
    unfriend(a: string, b: string) {
      friendships.delete(pair(a, b));
    },
    ignore(userId: string, ignoredId: string) {
      ignores.add(`${userId}:${ignoredId}`);
    },
    /** The friend is in the owner's group "melhores amigos". */
    bestFriend(ownerId: string, friendId: string) {
      bestFriends.add(`${ownerId}:${friendId}`);
    },
    amigosDown(down: boolean) {
      amigosAnswers = !down;
    },

    /** The reports sent to the staff since the last time, with the key of each. */
    reports() {
      return reports().map(({ key, value }) => ({ key, report: Report.decode(value) }));
    },

    /** Every notice the person's open pages were sent, oldest first, and forgets them. */
    async liveNotices(userId: string): Promise<LiveNotice[]> {
      const entries = await live.xRange(liveChannel(userId), '-', '+');
      await live.del(liveChannel(userId));
      return (entries ?? []).map(({ message }) => JSON.parse(message.notice ?? '{}') as LiveNotice);
    },

    /** As Recados announces it. */
    async scrapSent(authorId: string, ownerId: string, scrapId: string, hidden = false) {
      await kafka.send(
        'scraps',
        ScrapsEvent.encode({
          event: {
            $case: 'sent',
            value: {
              scrapId,
              ownerId,
              authorId,
              text: 'oi',
              rootId: scrapId,
              sentAt: Date.now(),
              hidden,
              rich: false,
            },
          },
        }).finish(),
      );
    },

    /** Amigos makes them friends, and announces it. */
    async announceFriends(requesterId: string, accepterId: string): Promise<void> {
      friendships.add(pair(requesterId, accepterId));
      await kafka.send(
        'friends',
        FriendsEvent.encode({
          event: { $case: 'created', value: { requesterId, accepterId } },
        }).finish(),
      );
    },
    /** Amigos undoes the friendship, and announces it. */
    async announceUnfriended(userId: string, friendId: string): Promise<void> {
      friendships.delete(pair(userId, friendId));
      await kafka.send(
        'friends',
        FriendsEvent.encode({ event: { $case: 'removed', value: { userId, friendId } } }).finish(),
      );
    },

    /** As Contas announces it. */
    async deleteAccount(userId: string): Promise<void> {
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    async stop() {
      chat.close();
      live.destroy();
      await service.close();
      await Promise.all([
        cassandra.stop(),
        postgres.stop(),
        redis.stop(),
        kafka.stop(),
        fakeFriends.stop(),
      ]);
    },
  };
}

export type Chat = Awaited<ReturnType<typeof startChat>>;
