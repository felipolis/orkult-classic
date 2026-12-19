import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  type FriendsServer,
  FriendsService,
  PendingRequest,
  Relation,
} from '@orkult/contracts/friends';
import { liveChannel } from '@orkult/contracts/live';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { type ScrapsServer, ScrapsService } from '@orkult/contracts/scraps';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { Cassandra, CassandraModule, migrateCassandra, runService } from '@orkult/service-kit';
import {
  freePort,
  startCassandra,
  startContainer,
  startFakeService,
  startKafka,
} from '@orkult/test-kit';
import { types } from 'cassandra-driver';
import { createClient } from 'redis';
import { ScrapsModule } from '../../src/scraps.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;

/**
 * The real service, with a Cassandra, a Redis and a Kafka of its own. Perfil and Amigos are
 * played by the test, from who has a profile, who is whose friend and who ignores whom.
 */
export async function startRecados() {
  const withProfile = new Set<string>();
  const friendships = new Set<string>();
  const ignores = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join(':');

  const [cassandra, redis, kafka, perfil, amigos] = await Promise.all([
    startCassandra(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka('accounts', 'scraps'),
    startFakeService<ProfilesServer>(ProfilesService, {
      getCards: async ({ userIds }) => ({
        cards: userIds
          .filter((id) => withProfile.has(id))
          .map((userId) => ({ userId, firstName: 'Pessoa', lastName: userId })),
      }),
    }),
    startFakeService<FriendsServer>(FriendsService, {
      getRelation: async ({ viewerId, ownerId }) => ({
        relation:
          viewerId === ownerId
            ? Relation.RELATION_SELF
            : friendships.has(pair(viewerId, ownerId))
              ? Relation.RELATION_FRIEND
              : Relation.RELATION_NONE,
        ownerIgnoresViewer: ignores.has(`${ownerId}:${viewerId}`),
        viewerIgnoresOwner: ignores.has(`${viewerId}:${ownerId}`),
        pending: PendingRequest.PENDING_REQUEST_NONE,
      }),
    }),
  ]);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'scraps',
    CASSANDRA_COPIES: '1',
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    KAFKA_BROKERS: kafka.address,
    FRIENDS_ADDRESS: amigos.address,
    PROFILES_ADDRESS: perfil.address,
    GRPC_ADDRESS: address,
  });
  await migrateCassandra('migrations');
  const announced = await kafka.watch('scraps');

  const service = await runService(ScrapsModule, [ScrapsService], CassandraModule);
  const scraps = connectTo<ScrapsServer>(ScrapsService, address, DEADLINE_MS);
  let lastId = 2_000;
  const live = createClient({ url: process.env.REDIS_URL });
  await live.connect();

  return {
    service,
    kafka,
    redis,
    ...scraps.calls,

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
    ignore(userId: string, ignoredId: string) {
      ignores.add(`${userId}:${ignoredId}`);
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

    async stop() {
      scraps.close();
      live.destroy();
      await service.close();
      await Promise.all([
        cassandra.stop(),
        redis.stop(),
        kafka.stop(),
        perfil.stop(),
        amigos.stop(),
      ]);
    },
  };
}

export type Recados = Awaited<ReturnType<typeof startRecados>>;
