import type { INestMicroservice } from '@nestjs/common';
import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService, StarterGroup } from '@orkult/contracts/friends';
import { liveChannel } from '@orkult/contracts/live';
import { type MediaServer, MediaService } from '@orkult/contracts/media';
import { type NotificationsServer, NotificationsService } from '@orkult/contracts/notifications';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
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
import { NotificationsModule } from '../../src/notifications.module.js';
import { startMailServer } from './mail-server.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;

export type Person = { email: string; language: string; name?: [string, string] };

/**
 * The real service, with its own Postgres, Cassandra, Redis, Kafka and mail server. Contas,
 * Perfil, Amigos and Mídia are played by the test: who exists, who is whose friend and in
 * which group, and who sees which album.
 */
export async function startNotifications(people: Record<string, Person>) {
  const friendships = new Set<string>();
  /** Group id → its owner and members. */
  const groups = new Map<string, { ownerId: string; members: Set<string> }>();
  /** Album id → its title and, for an album of chosen friends, who they are. */
  const albums = new Map<string, { title: string; chosen?: Set<string> }>();
  let contasDown = false;
  const pair = (a: string, b: string) => [a, b].sort().join(':');
  const friendsOf = (userId: string) =>
    [...friendships].flatMap((each) => {
      const [a, b] = each.split(':');
      return a === userId && b ? [b] : b === userId && a ? [a] : [];
    });

  const [postgres, cassandra, redis, kafka, mail] = await Promise.all([
    startPostgres(),
    startCassandra(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka(
      'accounts',
      'accounts.emails',
      'accounts.erasures',
      'apps',
      'communities.validations',
      'communities.invitations',
      'events',
      'friends',
      'media',
      'media.shares',
      'messages.notices',
      'moderation',
      'profiles',
      'profiles.crushes',
      'scraps',
      'staff.emails',
      'testimonials',
    ),
    startMailServer(),
  ]);
  const [fakeAccounts, fakeProfiles, fakeFriends, fakeMedia] = await Promise.all([
    startFakeService<AccountsServer>(AccountsService, {
      getAccount: async ({ userId }) => {
        if (contasDown) throw new Error('Contas is down');
        const person = people[userId];
        const account = person && { userId, email: person.email, language: person.language };
        return {
          account: account && { ...account, safetyFilter: true, contactEmail: account.email },
        };
      },
    }),
    startFakeService<ProfilesServer>(ProfilesService, {
      getCards: async ({ userIds }) => ({
        cards: userIds.flatMap((userId) => {
          const name = people[userId]?.name;
          return name ? [{ userId, firstName: name[0], lastName: name[1], unsafe: false }] : [];
        }),
      }),
    }),
    startFakeService<FriendsServer>(FriendsService, {
      allFriends: async ({ userId }) => ({ userIds: friendsOf(userId) }),
      listGroups: async ({ ownerId }) => ({
        groups: [...groups].flatMap(([groupId, group]) =>
          group.ownerId === ownerId
            ? [
                {
                  groupId,
                  name: '',
                  members: group.members.size,
                  hasFriend: false,
                  starter: StarterGroup.STARTER_GROUP_UNSPECIFIED,
                },
              ]
            : [],
        ),
      }),
      friendsAmong: async ({ ownerId, userIds, groupIds }) => ({
        friendIds: [
          ...new Set([
            ...userIds.filter((id) => friendships.has(pair(ownerId, id))),
            ...groupIds.flatMap((groupId) => {
              const group = groups.get(groupId);
              return group?.ownerId === ownerId ? [...group.members] : [];
            }),
          ]),
        ],
      }),
    }),
    startFakeService<MediaServer>(MediaService, {
      albumSeenBy: async ({ albumId, userIds }) => {
        const album = albums.get(albumId);
        if (!album) return { userIds: [], title: '' };
        const { chosen } = album;
        return {
          userIds: chosen ? userIds.filter((id) => chosen.has(id)) : userIds,
          title: album.title,
        };
      },
    }),
  ]);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    DATABASE_URL: postgres.url,
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'notifications',
    CASSANDRA_COPIES: '1',
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    KAFKA_BROKERS: kafka.address,
    SMTP_URL: mail.url,
    MAIL_FROM: 'orkult <noreply@orkult.local>',
    SITE_URL: 'http://orkult.test',
    PANEL_URL: 'http://admin.orkult.test',
    GRPC_ADDRESS: address,
    ACCOUNTS_ADDRESS: fakeAccounts.address,
    PROFILES_ADDRESS: fakeProfiles.address,
    FRIENDS_ADDRESS: fakeFriends.address,
    MEDIA_ADDRESS: fakeMedia.address,
    UNSUBSCRIBE_SECRET: 'a-secret-only-for-these-tests-of-notificacoes',
  });
  await migrateCassandra('migrations/cassandra');
  const start = () =>
    runService(NotificationsModule, [NotificationsService], [CassandraModule, PostgresModule]);
  let service: INestMicroservice = await start();
  const notifications = connectTo<NotificationsServer>(NotificationsService, address, DEADLINE_MS);
  const live = createClient({ url: process.env.REDIS_URL });
  await live.connect();

  return {
    postgres,
    kafka,
    mail,
    ...notifications.calls,
    get service() {
      return service;
    },
    async restart() {
      await service.close();
      service = await start();
    },
    async stopService() {
      await service.close();
    },

    befriend(a: string, b: string) {
      friendships.add(pair(a, b));
    },
    unfriend(a: string, b: string) {
      friendships.delete(pair(a, b));
    },
    group(groupId: string, ownerId: string, members: string[]) {
      groups.set(groupId, { ownerId, members: new Set(members) });
    },
    deleteGroup(groupId: string) {
      groups.delete(groupId);
    },
    /** Contas stops answering, or answers again. */
    contasAnswers(answers: boolean) {
      contasDown = !answers;
    },
    /** Contas no longer knows the person. */
    forget(userId: string) {
      delete people[userId];
    },
    album(albumId: string, title: string, chosen?: string[]) {
      albums.set(albumId, { title, ...(chosen ? { chosen: new Set(chosen) } : {}) });
    },

    /** How many live notices the person's open pages were sent. */
    liveNotices(userId: string): Promise<number> {
      return live.xLen(liveChannel(userId));
    },

    async stop() {
      notifications.close();
      live.destroy();
      await service.close();
      await Promise.all([
        postgres.stop(),
        cassandra.stop(),
        redis.stop(),
        kafka.stop(),
        mail.stop(),
        fakeAccounts.stop(),
        fakeProfiles.stop(),
        fakeFriends.stop(),
        fakeMedia.stop(),
      ]);
    },
  };
}
