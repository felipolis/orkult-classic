import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  Access,
  type CommunitiesServer,
  CommunitiesService,
  ContentPrivacy,
  type Draft,
  SectionMode,
} from '@orkult/contracts/communities';
import { CommunityEvent, ValidationAsked } from '@orkult/contracts/communities-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { Report } from '@orkult/contracts/reports';
import { CassandraModule, migrateCassandra, PostgresModule, runService } from '@orkult/service-kit';
import {
  freePort,
  startCassandra,
  startContainer,
  startFakeService,
  startKafka,
  startPostgres,
  startSeaweedfs,
  watchOutbox,
} from '@orkult/test-kit';
import { createClient } from 'redis';
import sharp from 'sharp';
import { CommunitiesModule } from '../../src/communities.module.js';
import { Cleanup } from '../../src/lifecycle/cleanup.js';
import { ErasePerson } from '../../src/lifecycle/erase-person.js';
import { CountsAnnouncer } from '../../src/search/counts.announcer.js';

const DEADLINE_MS = 20_000;
const REDIS_PORT = 6379;
const ERASED_WITHIN_MS = 30_000;

/** A community anyone may join, with every section on its page. */
export function draft(changes: Partial<Draft> = {}): Draft {
  return {
    name: 'Eu adoro pão de queijo',
    description: 'Para quem não vive sem.',
    category: 'food_drink_wine',
    language: 'pt-BR',
    country: 'BR',
    access: Access.ACCESS_OPEN,
    emailDomain: '',
    content: ContentPrivacy.CONTENT_PRIVACY_EVERYONE,
    sections: {
      forum: SectionMode.SECTION_MODE_SHOWN,
      polls: SectionMode.SECTION_MODE_SHOWN,
      events: SectionMode.SECTION_MODE_SHOWN,
    },
    news: false,
    membersMessage: false,
    ...changes,
  };
}

/**
 * The real service, with its own Postgres, Cassandra, Redis, Kafka and SeaweedFS. Perfil is played
 * by the test, from who has a profile; Debezium too: `announced` reads what the outbox announced.
 */
export async function startComunidades() {
  const withProfile = new Set<string>();
  const [cassandra, postgres, redis, kafka, files, perfil] = await Promise.all([
    startCassandra(),
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka('accounts', 'accounts.erasures', 'communities.validations', 'moderation'),
    startSeaweedfs('community-photos'),
    startFakeService<ProfilesServer>(ProfilesService, {
      getCards: async ({ userIds }) => ({
        cards: userIds
          .filter((id) => withProfile.has(id))
          .map((userId) => ({ userId, firstName: 'Pessoa', lastName: userId, unsafe: false })),
      }),
    }),
  ]);
  const address = `127.0.0.1:${await freePort()}`;
  const redisUrl = `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`;
  Object.assign(process.env, {
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'communities',
    CASSANDRA_COPIES: '1',
    DATABASE_URL: postgres.url,
    REDIS_URL: redisUrl,
    KAFKA_BROKERS: kafka.address,
    PROFILES_ADDRESS: perfil.address,
    GRPC_ADDRESS: address,
    S3_URL: files.url,
    S3_ACCESS_KEY: files.accessKey,
    S3_SECRET_KEY: files.secretKey,
  });
  await migrateCassandra('cassandra');
  const outbox = await watchOutbox(postgres.pool);
  // Read once, each announcement waits here until a look at its own topic takes it.
  let waiting: Awaited<ReturnType<typeof outbox>> = [];
  async function announcedTo(topic: string): Promise<Uint8Array[]> {
    waiting.push(...(await outbox()));
    const taken = waiting.filter((each) => each.topic === topic).map(({ payload }) => payload);
    waiting = waiting.filter((each) => each.topic !== topic);
    return taken;
  }
  const service = await runService(
    CommunitiesModule,
    [CommunitiesService],
    [CassandraModule, PostgresModule],
  );
  const communities = connectTo<CommunitiesServer>(CommunitiesService, address, DEADLINE_MS);
  const counters = createClient({ url: redisUrl });
  await counters.connect();
  let lastId = 5_000;

  const comunidades = {
    service,
    ...communities.calls,
    database: postgres.pool,
    files,

    /** Someone with a profile. */
    newPerson(): string {
      lastId += 1;
      const id = String(lastId);
      withProfile.add(id);
      return id;
    },

    async newCommunity(ownerId: string, changes: Partial<Draft> = {}): Promise<string> {
      const { outcome } = await communities.calls.createCommunity({
        ownerId,
        draft: draft(changes),
      });
      if (outcome?.$case !== 'created') throw new Error(`no community: ${JSON.stringify(outcome)}`);
      return outcome.value.id;
    },

    /** People who joined an open community. */
    async members(communityId: string, count: number): Promise<string[]> {
      const people = Array.from({ length: count }, () => comunidades.newPerson());
      for (const userId of people) await communities.calls.join({ userId, communityId });
      return people;
    },

    async newTopic(communityId: string, authorId: string, title = 'Qual o melhor?') {
      const { outcome } = await communities.calls.createTopic({
        communityId,
        authorId,
        title,
        body: 'O de Minas, claro.',
      });
      if (outcome?.$case !== 'created') throw new Error(`no topic: ${JSON.stringify(outcome)}`);
      return outcome.value;
    },

    /** The links to validated communities announced since the last time. */
    async validations(): Promise<ValidationAsked[]> {
      return (await announcedTo('communities.validations')).map((payload) =>
        ValidationAsked.decode(payload),
      );
    },

    /** What went to the search since the last time, in order. */
    async searchable(): Promise<CommunityEvent['event'][]> {
      return (await announcedTo('communities')).map(
        (payload) => CommunityEvent.decode(payload).event,
      );
    },

    /** The reports sent to the staff since the last time. */
    async reports(): Promise<Report[]> {
      return (await announcedTo('reports')).map((payload) => Report.decode(payload));
    },

    /** As Moderação announces what the staff decided. */
    async staffSay(event: NonNullable<ModerationEvent['event']>): Promise<void> {
      await kafka.send('moderation', ModerationEvent.encode({ event }).finish());
    },

    /** The counts of members that changed, told to the search now. */
    async announceCounts(): Promise<void> {
      await service.get(CountsAnnouncer).announceAll();
    },

    /** As if the minute of writing had passed for everyone. */
    async forgetFlood(): Promise<void> {
      for await (const keys of counters.scanIterator({ MATCH: 'communities:writes:*' })) {
        if (keys.length) await counters.del(keys);
      }
    },

    /** Every pending cleanup, now, however recent. */
    async cleanUp(): Promise<void> {
      await service.get(Cleanup).cleanAll(undefined, '0 seconds', '0 seconds');
    },

    /** What the service does when Contas announces that someone left, done right here. */
    async erase(userId: string): Promise<void> {
      withProfile.delete(userId);
      await service.get(ErasePerson).erase(userId);
    },

    /** As Contas announces it; then waits until the service has heard it. */
    async deleteAccount(userId: string): Promise<void> {
      withProfile.delete(userId);
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
      const deadline = Date.now() + ERASED_WITHIN_MS;
      while (Date.now() < deadline) {
        const { rowCount } = await postgres.pool.query(
          'SELECT FROM erased_users WHERE user_id = $1',
          [userId],
        );
        if (rowCount) return;
        await new Promise((done) => setTimeout(done, 100));
      }
      throw new Error(`${userId} was never erased`);
    },

    async stop() {
      communities.close();
      await counters.quit();
      await service.close();
      await Promise.all([
        cassandra.stop(),
        postgres.stop(),
        redis.stop(),
        kafka.stop(),
        files.stop(),
        perfil.stop(),
      ]);
    },
  };
  return comunidades;
}

export type Comunidades = Awaited<ReturnType<typeof startComunidades>>;

/** A small photo, as anyone sends one. */
export function photo(): Promise<Buffer> {
  return sharp({ create: { width: 300, height: 200, channels: 3, background: '#3366cc' } })
    .jpeg()
    .toBuffer();
}
