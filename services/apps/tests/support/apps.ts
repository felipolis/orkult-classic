import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { AccountEvent, PersonErased } from '@orkult/contracts/accounts-events';
import { type AppsServer, AppsService, View } from '@orkult/contracts/apps';
import { AppsAnnouncement } from '@orkult/contracts/apps-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  type FriendsServer,
  FriendsService,
  PendingRequest,
  Relation,
} from '@orkult/contracts/friends';
import { type MessagesServer, MessagesService } from '@orkult/contracts/messages';
import { ModerationEvent } from '@orkult/contracts/moderation';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { ContentKind, Report } from '@orkult/contracts/reports';
import { CassandraModule, migrateCassandra, PostgresModule, runService } from '@orkult/service-kit';
import {
  freePort,
  startCassandra,
  startFakeService,
  startKafka,
  startPostgres,
  watchOutbox,
} from '@orkult/test-kit';
import { AppsModule } from '../../src/apps.module.js';
import { Counts } from '../../src/catalog/counts.js';
import { RestApi } from '../../src/rest/rest-api.js';

const DEADLINE_MS = 20_000;
export const SITE = 'http://localhost:4700';
/** Who of the staff decides in these tests. */
export const STAFF_ID = '0b9c1c1e-6d1f-4c39-9c43-3f6f6d0a9a10';

/** What a test card says; anything left out is a plain app with both views. */
export type CardParts = {
  /** The account the card names as its developer; none when left out. */
  developer?: string;
  title?: string;
  author?: string;
  description?: string;
  feature?: string;
  /** Whole Content lines, in place of the two usual ones. */
  contents?: string;
  thumbnail?: string;
};

/**
 * The real service, with a Postgres, a Cassandra and a Kafka of its own, and a developer's site
 * that serves the cards the test writes. Perfil, Amigos and Mensagens are played by the test.
 */
export async function startApps() {
  const withProfile = new Set<string>();
  const friendships = new Set<string>();
  const ignores = new Set<string>();
  /** Whose whole profile nobody else sees. */
  const closed = new Set<string>();
  const unsafe = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join(':');
  const friendsOf = (userId: string) =>
    [...friendships].flatMap((key) => {
      const [a, b] = key.split(':') as [string, string];
      return a === userId ? [b] : b === userId ? [a] : [];
    });
  /** What reached Mensagens, as it was asked. */
  const sent: { senderId: string; sendKey: string; to: string; subject: string; body: string }[] =
    [];
  let mensagensWaits = false;

  /** The developer's site: each path, the XML it answers, or where it sends elsewhere. */
  const cards = new Map<string, string>();
  const moved = new Map<string, string>();
  const sitePort = await freePort();
  const server = createServer((request, response) => {
    const to = moved.get(request.url ?? '');
    if (to) {
      response.writeHead(302, { location: to });
      return response.end();
    }
    const card = cards.get(request.url ?? '');
    response.writeHead(card === undefined ? 404 : 200, { 'content-type': 'application/xml' });
    response.end(card ?? 'not here');
  });
  await new Promise<void>((resolve) => server.listen(sitePort, '127.0.0.1', resolve));
  const developerSite = `http://127.0.0.1:${sitePort}`;

  const [cassandra, postgres, kafka, fakeProfiles, fakeFriends, fakeMessages] = await Promise.all([
    startCassandra(),
    startPostgres(),
    startKafka('accounts', 'accounts.erasures', 'apps', 'moderation'),
    startFakeService<ProfilesServer>(ProfilesService, {
      seesPage: async ({ ownerId, viewerId }) => ({
        sees: ownerId === viewerId || !closed.has(ownerId),
      }),
      getCards: async ({ userIds }) => ({
        cards: userIds
          .filter((id) => withProfile.has(id))
          .map((userId) => ({
            userId,
            firstName: 'Pessoa',
            lastName: userId,
            photo: `/photos/${userId}/large.jpg`,
            smallPhoto: `/photos/${userId}/small.jpg`,
            unsafe: unsafe.has(userId),
          })),
      }),
    }),
    startFakeService<FriendsServer>(FriendsService, {
      allFriends: async ({ userId }) => ({ userIds: friendsOf(userId) }),
      closeFriends: async ({ userId, among }) => ({
        userIds: among.filter(
          (other) =>
            friendships.has(pair(userId, other)) &&
            !ignores.has(`${userId}:${other}`) &&
            !ignores.has(`${other}:${userId}`),
        ),
      }),
      getRelation: async ({ viewerId, ownerId }) => ({
        relation:
          viewerId === ownerId
            ? Relation.RELATION_SELF
            : friendships.has(pair(viewerId, ownerId))
              ? Relation.RELATION_FRIEND
              : Relation.RELATION_NONE,
        ownerIgnoresViewer: ignores.has(`${ownerId}:${viewerId}`),
        viewerIgnoresOwner: ignores.has(`${viewerId}:${ownerId}`),
        bookmarked: false,
        needsEmail: false,
        pending: PendingRequest.PENDING_REQUEST_NONE,
      }),
    }),
    startFakeService<MessagesServer>(MessagesService, {
      sendMessage: async ({ senderId, sendKey, to, subject, body }) => {
        if (mensagensWaits) return { outcome: { $case: 'waitSeconds', value: 60 } };
        if (!sent.some((message) => message.sendKey === sendKey)) {
          sent.push({ senderId, sendKey, to: String(to?.value), subject, body });
        }
        return { outcome: { $case: 'sent', value: randomUUID() } };
      },
    }),
  ]);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'apps',
    CASSANDRA_COPIES: '1',
    DATABASE_URL: postgres.url,
    KAFKA_BROKERS: kafka.address,
    FRIENDS_ADDRESS: fakeFriends.address,
    PROFILES_ADDRESS: fakeProfiles.address,
    MESSAGES_ADDRESS: fakeMessages.address,
    CARD_HOSTS: `127.0.0.1:${sitePort}`,
    SITE_URL: SITE,
    APP_TOKEN_SECRET: 'a secret only for these tests, long enough',
    HTTP_ADDRESS: '127.0.0.1:0',
    GRPC_ADDRESS: address,
  });
  await migrateCassandra('migrations/cassandra');
  const outbox = await watchOutbox(postgres.pool);
  const erasures = await kafka.watch('accounts.erasures');

  const service = await runService(AppsModule, [AppsService], [PostgresModule, CassandraModule]);
  const apps = connectTo<AppsServer>(AppsService, address, DEADLINE_MS);
  let lastId = 5_000;

  const helpers = {
    service,
    ...apps.calls,
    database: postgres.pool,
    developerSite,
    /** Where the REST API answers. */
    restApi: `http://127.0.0.1:${service.get(RestApi).port()}`,
    sent,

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
    closeProfile(userId: string) {
      closed.add(userId);
    },
    markUnsafe(userId: string) {
      unsafe.add(userId);
    },
    /** Mensagens holds the sender's messages for the hour, or lets them go again. */
    mensagensWaits(waits: boolean) {
      mensagensWaits = waits;
    },

    /** Writes a card on the developer's site, and returns its address. */
    card(path: string, parts: CardParts = {}): string {
      const contents =
        parts.contents ??
        `<Content type="url" view="canvas" href="/${path}/canvas.html" />
         <Content type="url" view="profile" href="/${path}/profile.html" />`;
      cards.set(
        `/${path}.xml`,
        `<?xml version="1.0" encoding="UTF-8"?>
<Module>
  <ModulePrefs title="${parts.title ?? `App ${path}`}" author="${parts.author ?? 'Edu'}"
    description="${parts.description ?? 'Um app de teste.'}"
    thumbnail="${parts.thumbnail ?? `/${path}/logo.png`}">
    <Require feature="${parts.feature ?? 'opensocial-0.8'}" />
    ${parts.developer ? `<Optional feature="orkult.developer"><Param name="id">${parts.developer}</Param></Optional>` : ''}
  </ModulePrefs>
  ${contents}
</Module>`,
      );
      return `${developerSite}/${path}.xml`;
    },
    /** Writes any text where a card was. */
    serve(path: string, body: string) {
      cards.set(path, body);
    },

    /** The site answers this path with a redirect. */
    redirect(path: string, to: string) {
      moved.set(path, to);
    },

    /** A new app by a new developer, approved by the staff. */
    async approvedApp(path = randomUUID(), parts: CardParts = {}): Promise<string> {
      const developer = helpers.newPerson();
      const made = await apps.calls.registerApp({
        developerId: developer,
        cardUrl: helpers.card(path, { developer, ...parts }),
      });
      if (made.outcome?.$case !== 'appId')
        throw new Error(`not registered: ${made.outcome?.value}`);
      await helpers.review(made.outcome.value, true);
      return made.outcome.value;
    },

    /** The staff decide on the card as it now waits for them. */
    async review(appId: string, approved: boolean, refusal = '') {
      const waiting = (await apps.calls.pendingApps({})).apps.find(
        (app) => app.card?.appId === appId,
      );
      return apps.calls.reviewApp({
        appId,
        approved,
        refusal,
        staffId: STAFF_ID,
        sentAt: waiting?.sentAt ?? Date.now(),
      });
    },

    /** Adds the app, with both boxes checked unless said. */
    async add(userId: string, appId: string, onProfile = true, postsUpdates = true) {
      return apps.calls.addApp({ userId, appId, onProfile, postsUpdates });
    },

    /** The token of the view the viewer opened, as the app finds it after "#". */
    async tokenOf(viewerId: string, ownerId: string, appId: string, view = View.VIEW_CANVAS) {
      const { opened } = await apps.calls.openApp({ viewerId, ownerId, appId, view });
      if (!opened) throw new Error('not opened');
      const token = new URLSearchParams(new URL(opened.frameUrl).hash.slice(1)).get('token');
      if (!token) throw new Error('no token');
      return token;
    },

    /** The hourly count, now. */
    async count(): Promise<void> {
      await service.get(Counts).count();
    },

    /** As Contas announces it. Perfil takes the profile away too. */
    async deleteAccount(userId: string): Promise<void> {
      withProfile.delete(userId);
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    /** The confirmations of erasure since the last time. */
    erasures() {
      return erasures().map(({ value }) => PersonErased.decode(value));
    },

    /** The staff removed an app after a report, as Moderação announces it. */
    async removedByStaff(appId: string): Promise<void> {
      const content = { kind: ContentKind.CONTENT_KIND_APP, id: appId, authorId: '', placeId: '' };
      await kafka.send(
        'moderation',
        ModerationEvent.encode({ event: { $case: 'removed', value: { content } } }).finish(),
      );
    },

    /** The reports Apps sent to Moderação since the last time. */
    async reports() {
      return (await outbox())
        .filter(({ topic }) => topic === 'reports')
        .map(({ payload }) => Report.decode(payload));
    },

    /** What Apps announced since the last time. */
    async announced() {
      return (await outbox())
        .filter(({ topic }) => topic === 'apps')
        .map(({ key, payload }) => ({ key, ...AppsAnnouncement.decode(payload).announcement }));
    },

    async stop() {
      apps.close();
      await service.close();
      server.close();
      await Promise.all([
        cassandra.stop(),
        postgres.stop(),
        kafka.stop(),
        fakeProfiles.stop(),
        fakeFriends.stop(),
        fakeMessages.stop(),
      ]);
    },
  };
  return helpers;
}

export type Apps = Awaited<ReturnType<typeof startApps>>;
