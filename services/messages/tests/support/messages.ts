import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  type CommunitiesServer,
  CommunitiesService,
  MembersMessageDenial,
} from '@orkult/contracts/communities';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { liveChannel } from '@orkult/contracts/live';
import { type MessagesServer, MessagesService } from '@orkult/contracts/messages';
import { MessagesEvent, NoticeSent } from '@orkult/contracts/messages-events';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { type Content, Report } from '@orkult/contracts/reports';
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
import { MessagesModule } from '../../src/messages.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;

/**
 * The real service, with a Cassandra, a Redis and a Kafka of its own. Perfil, Amigos and
 * Comunidades are played by the test: who has a profile, whose groups hold whom, who ignores
 * whom, and which communities take messages to their members.
 */
export async function startMessages() {
  const withProfile = new Set<string>();
  /** Group id → its owner and the friends in it. */
  const groups = new Map<string, { ownerId: string; memberIds: string[] }>();
  const ignores = new Set<string>();
  /** Community id → who may write to its members, and the members. */
  const communities = new Map<string, { moderatorIds: string[]; memberIds: string[] }>();

  const [cassandra, redis, kafka, fakeProfiles, fakeFriends, fakeCommunities] = await Promise.all([
    startCassandra(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka(
      'accounts',
      'accounts.erasures',
      'messages',
      'messages.notices',
      'moderation',
      'reports',
    ),
    startFakeService<ProfilesServer>(ProfilesService, {
      getCards: async ({ userIds }) => ({
        cards: userIds
          .filter((id) => withProfile.has(id))
          .map((userId) => ({ userId, firstName: 'Pessoa', lastName: userId, unsafe: false })),
      }),
    }),
    startFakeService<FriendsServer>(FriendsService, {
      friendsAmong: async ({ ownerId, groupIds }) => ({
        friendIds: groupIds.flatMap((id) => {
          const group = groups.get(id);
          return group?.ownerId === ownerId ? group.memberIds : [];
        }),
      }),
      whoIgnores: async ({ userId, among }) => ({
        userIds: among.filter((id) => ignores.has(`${id}:${userId}`)),
      }),
    }),
    startFakeService<CommunitiesServer>(CommunitiesService, {
      listMessageRecipients: async ({ communityId, senderId }) => {
        const community = communities.get(communityId);
        if (!community) {
          return {
            outcome: {
              $case: 'denial',
              value: MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_NO_COMMUNITY,
            },
          };
        }
        if (!community.moderatorIds.includes(senderId)) {
          return {
            outcome: {
              $case: 'denial',
              value: MembersMessageDenial.MEMBERS_MESSAGE_DENIAL_NOT_MODERATOR,
            },
          };
        }
        return {
          outcome: {
            $case: 'recipients',
            value: { userIds: community.memberIds.filter((id) => id !== senderId) },
          },
        };
      },
    }),
  ]);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'messages',
    CASSANDRA_COPIES: '1',
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    KAFKA_BROKERS: kafka.address,
    FRIENDS_ADDRESS: fakeFriends.address,
    PROFILES_ADDRESS: fakeProfiles.address,
    COMMUNITIES_ADDRESS: fakeCommunities.address,
    GRPC_ADDRESS: address,
  });
  await migrateCassandra('migrations/cassandra');
  const announced = await kafka.watch('messages');
  const reports = await kafka.watch('reports');

  const service = await runService(MessagesModule, [MessagesService], [CassandraModule]);
  const messages = connectTo<MessagesServer>(MessagesService, address, DEADLINE_MS);
  const live = createClient({ url: process.env.REDIS_URL });
  await live.connect();
  let lastId = 3_000;

  return {
    service,
    kafka,
    ...messages.calls,

    /** Someone with a profile. */
    newPerson(): string {
      lastId += 1;
      const id = String(lastId);
      withProfile.add(id);
      return id;
    },
    /** A group of the owner's friends. */
    newGroup(ownerId: string, memberIds: string[]): string {
      lastId += 1;
      const id = String(lastId);
      groups.set(id, { ownerId, memberIds });
      return id;
    },
    /** A community that takes messages to its members from these moderators. */
    newCommunity(moderatorIds: string[], memberIds: string[]): string {
      lastId += 1;
      const id = String(lastId);
      communities.set(id, { moderatorIds, memberIds: [...moderatorIds, ...memberIds] });
      return id;
    },
    ignore(userId: string, ignoredId: string) {
      ignores.add(`${userId}:${ignoredId}`);
    },

    /** How many live notices the person's open pages were sent. */
    async liveNotices(userId: string): Promise<number> {
      return live.xLen(liveChannel(userId));
    },

    /** As Notificações asks for it. */
    async notice(notice: NoticeSent): Promise<void> {
      await kafka.send('messages.notices', NoticeSent.encode(notice).finish());
    },

    /** As Contas announces it. Perfil takes the profile away too. */
    async deleteAccount(userId: string): Promise<void> {
      withProfile.delete(userId);
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    /** What reached the topic "messages" since the last time, with the key and id of each. */
    announced() {
      return announced().map(({ key, id, value }) => ({
        key,
        id,
        event: MessagesEvent.decode(value).event,
      }));
    },

    /** The reports sent to the staff since the last time. */
    reports() {
      return reports().map(({ key, id, value }) => ({ key, id, report: Report.decode(value) }));
    },

    /** As Moderação announces that the staff removed a message. */
    async removedByStaff(content: Content): Promise<void> {
      await kafka.send(
        'moderation',
        ModerationEvent.encode({ event: { $case: 'removed', value: { content } } }).finish(),
      );
    },

    /** Runs a statement on the service's own tables, as a fall halfway would leave them. */
    cql(query: string, params: unknown[]): Promise<types.ResultSet> {
      return service.get(Cassandra).client.execute(query, params, { prepare: true });
    },
    long: (id: string) => types.Long.fromString(id),
    uuid: (id: string) => types.Uuid.fromString(id),

    async stop() {
      messages.close();
      live.destroy();
      await service.close();
      await Promise.all([
        cassandra.stop(),
        redis.stop(),
        kafka.stop(),
        fakeProfiles.stop(),
        fakeFriends.stop(),
        fakeCommunities.stop(),
      ]);
    },
  };
}

export type TestMessages = Awaited<ReturnType<typeof startMessages>>;
