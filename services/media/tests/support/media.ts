import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as wait } from 'node:timers/promises';
import { AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import { type EventsServer, EventsService } from '@orkult/contracts/events';
import {
  type FriendsServer,
  FriendsService,
  PendingRequest,
  Relation,
} from '@orkult/contracts/friends';
import {
  AlbumAudience,
  type MediaServer,
  MediaService,
  type StartUploadRequest,
} from '@orkult/contracts/media';
import { AlbumShared, MediaEvent } from '@orkult/contracts/media-events';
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
import { Cleanup } from '../../src/lifecycle/cleanup.js';
import { MediaModule } from '../../src/media.module.js';

const DEADLINE_MS = 20_000;
const PROCESSED_WITHIN_MS = 20_000;
const REDIS_PORT = 6379;

/** Videos YouTube knows in the tests, by id; one more forbids being embedded. */
export const KNOWN_VIDEOS: Record<string, string> = {
  dQw4w9WgXcQ: 'Never Gonna Give You Up',
  '9bZkp7q19f0': 'Gangnam Style',
};
export const NOT_EMBEDDABLE = 'aaaaaaaaaaa';
/** One YouTube never answers about. */
export const NEVER_ANSWERED = 'neverAnswer';

/** An event as Eventos would tell of it: who sees it, and who adds photos to it. */
type PlayedEvent = {
  ownerId: string;
  seenBy: Set<string> | 'all';
  addedBy: Set<string>;
};

/**
 * The real service, with its own Postgres, Cassandra, Redis, Kafka and SeaweedFS. Perfil, Amigos and
 * Eventos are played by the test, and so is YouTube's oEmbed. Debezium is played too: `deliver` sends what
 * the outbox announced to Kafka, where Mídia's own worker reads it.
 */
export async function startMedia() {
  const withProfile = new Set<string>();
  const friendships = new Set<string>();
  const groups = new Map<string, Set<string>>();
  const events = new Map<string, PlayedEvent>();
  const pair = (a: string, b: string) => [a, b].sort().join(':');
  const areFriends = (a: string, b: string) => friendships.has(pair(a, b));
  const friendsOf = (id: string) =>
    [...friendships].flatMap((each) => {
      const [a, b] = each.split(':');
      return a === id ? [b as string] : b === id ? [a as string] : [];
    });

  const youtube = createServer((request, response) => {
    const asked = new URL(request.url ?? '/', 'http://localhost').searchParams.get('url') ?? '';
    const id = new URL(asked).searchParams.get('v') ?? '';
    if (id === NEVER_ANSWERED) return;
    if (id === NOT_EMBEDDABLE) return void response.writeHead(401).end();
    const title = KNOWN_VIDEOS[id];
    if (!title) return void response.writeHead(404).end();
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ title }));
  });
  await new Promise<void>((done) => youtube.listen(0, '127.0.0.1', done));

  const [cassandra, postgres, redis, kafka, files, fakeProfiles, fakeFriends, fakeEvents] =
    await Promise.all([
      startCassandra(),
      startPostgres(),
      startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
      startKafka('accounts', 'accounts.erasures', 'media', 'media.shares', 'reports', 'moderation'),
      startSeaweedfs('media', 'private'),
      startFakeService<ProfilesServer>(ProfilesService, {
        getCards: async ({ userIds }) => ({
          cards: userIds
            .filter((id) => withProfile.has(id))
            .map((userId) => ({ userId, firstName: 'Pessoa', lastName: userId, unsafe: false })),
        }),
      }),
      startFakeService<FriendsServer>(FriendsService, {
        getRelation: async ({ viewerId, ownerId }) => ({
          relation:
            viewerId === ownerId
              ? Relation.RELATION_SELF
              : areFriends(viewerId, ownerId)
                ? Relation.RELATION_FRIEND
                : friendsOf(viewerId).some((middle) => areFriends(middle, ownerId))
                  ? Relation.RELATION_FRIEND_OF_FRIEND
                  : Relation.RELATION_NONE,
          ownerIgnoresViewer: false,
          viewerIgnoresOwner: false,
          bookmarked: false,
          needsEmail: false,
          pending: PendingRequest.PENDING_REQUEST_NONE,
        }),
        friendsAmong: async ({ ownerId, userIds, groupIds }) => ({
          friendIds: [
            ...new Set([
              ...userIds.filter((id) => areFriends(ownerId, id)),
              ...groupIds.flatMap((groupId) => [...(groups.get(`${ownerId}:${groupId}`) ?? [])]),
            ]),
          ],
        }),
      }),
      startFakeService<EventsServer>(EventsService, {
        eventAccess: async ({ userId, eventId }) => {
          const event = events.get(eventId);
          if (!event) return { ownerId: '', sees: false, adds: false };
          return {
            ownerId: event.ownerId,
            sees: event.seenBy === 'all' || event.seenBy.has(userId) || userId === event.ownerId,
            adds: userId === event.ownerId || event.addedBy.has(userId),
          };
        },
      }),
    ]);
  const address = `127.0.0.1:${await freePort()}`;
  const redisUrl = `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`;
  Object.assign(process.env, {
    CASSANDRA_CONTACT_POINTS: cassandra.contactPoint,
    CASSANDRA_DATACENTER: cassandra.datacenter,
    CASSANDRA_KEYSPACE: 'media',
    CASSANDRA_COPIES: '1',
    DATABASE_URL: postgres.url,
    KAFKA_BROKERS: kafka.address,
    REDIS_URL: redisUrl,
    FRIENDS_ADDRESS: fakeFriends.address,
    PROFILES_ADDRESS: fakeProfiles.address,
    EVENTS_ADDRESS: fakeEvents.address,
    GRPC_ADDRESS: address,
    S3_URL: files.url,
    S3_PUBLIC_URL: files.url,
    S3_ACCESS_KEY: files.accessKey,
    S3_SECRET_KEY: files.secretKey,
    YOUTUBE_OEMBED_URL: `http://127.0.0.1:${(youtube.address() as AddressInfo).port}/oembed`,
  });
  await migrateCassandra('migrations/cassandra');
  const outbox = await watchOutbox(postgres.pool);
  const service = await runService(MediaModule, [MediaService], [CassandraModule, PostgresModule]);
  const media = connectTo<MediaServer>(MediaService, address, DEADLINE_MS);
  const counters = createClient({ url: redisUrl });
  await counters.connect();
  let lastId = 5_000;
  const announced: Awaited<ReturnType<typeof outbox>> = [];

  const testMedia = {
    service,
    ...media.calls,
    database: postgres.pool,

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
    /** An event, as Eventos keeps it; "all" sees an open or public one. */
    event(eventId: string, ownerId: string, seenBy: string[] | 'all', addedBy: string[] = []) {
      events.set(eventId, {
        ownerId,
        seenBy: seenBy === 'all' ? 'all' : new Set(seenBy),
        addedBy: new Set(addedBy),
      });
    },
    /** One of the owner's groups, as Amigos keeps it. */
    group(ownerId: string, groupId: string, memberIds: string[]) {
      groups.set(`${ownerId}:${groupId}`, new Set(memberIds));
    },

    /** As Debezium does: what the outbox announced goes to Kafka, and is kept for `announced`. */
    async deliver(): Promise<void> {
      const now = await outbox();
      announced.push(...now);
      for (const { topic, payload } of now) await kafka.send(topic, payload);
    },

    /** What reached topic "media" since the last time, delivered or not. */
    async announced() {
      await testMedia.deliver();
      const all = announced.splice(0);
      return {
        media: all
          .filter(({ topic }) => topic === 'media')
          .map(({ key, payload }) => ({ key, event: MediaEvent.decode(payload).event })),
        shares: all
          .filter(({ topic }) => topic === 'media.shares')
          .map(({ key, payload }) => ({ key, event: AlbumShared.decode(payload) })),
        reports: all
          .filter(({ topic }) => topic === 'reports')
          .map(({ key, payload }) => ({ key, report: Report.decode(payload) })),
      };
    },

    /** As Moderação announces what the staff decided. */
    async staffSay(event: NonNullable<ModerationEvent['event']>): Promise<void> {
      await kafka.send('moderation', ModerationEvent.encode({ event }).finish());
    },

    async newAlbum(
      ownerId: string,
      audience = AlbumAudience.ALBUM_AUDIENCE_EVERYONE,
      chosenIds: string[] = [],
    ): Promise<string> {
      const { outcome } = await media.calls.createAlbum({
        ownerId,
        draft: { title: 'Praia', description: '', audience, chosenIds, chosenGroupIds: [] },
      });
      if (outcome?.$case !== 'created') throw new Error(`no album: ${JSON.stringify(outcome)}`);
      return outcome.value.id;
    },

    /** Sends the file as the browser does, says so, and waits until the worker has read it. */
    async upload(ownerId: string, into: Into, file: Buffer = photo()): Promise<string> {
      const photoId = await testMedia.send(ownerId, into, file);
      await testMedia.deliver();
      await testMedia.processed(photoId);
      return photoId;
    },

    /** A photo for a scrap, which the scrap has claimed. */
    async scrapPhoto(authorId: string): Promise<string> {
      const photoId = await testMedia.upload(authorId, SCRAPS_ALBUM);
      await media.calls.claimScrapPhoto({ authorId, photoId });
      return photoId;
    },

    /** As if a day had passed since the photo was sent. */
    async age(photoId: string): Promise<void> {
      await postgres.pool.query(
        `UPDATE photos SET added_at = added_at - interval '2 days' WHERE id = $1`,
        [photoId],
      );
    },

    /** The first two steps only: the row and the file, said to be there. */
    async send(ownerId: string, into: Into, file: Buffer, type = 'image/jpeg') {
      const { outcome } = await media.calls.startUpload({
        ownerId,
        into: uploadInto(into),
        contentType: type,
        size: file.length,
      });
      if (outcome?.$case !== 'upload') throw new Error(`no upload: ${JSON.stringify(outcome)}`);
      const sent = await fetch(outcome.value.address, {
        method: 'PUT',
        body: new Uint8Array(file),
      });
      if (!sent.ok) throw new Error(`the bucket said ${sent.status}`);
      await media.calls.finishUpload({ ownerId, photoId: outcome.value.photoId });
      return outcome.value.photoId;
    },

    /** Until the worker has made the photo ready, or rejected it. */
    async processed(photoId: string): Promise<void> {
      const deadline = Date.now() + PROCESSED_WITHIN_MS;
      while (Date.now() < deadline) {
        const { rowCount } = await postgres.pool.query(
          `SELECT FROM photos WHERE id = $1 AND state IN ('waiting', 'received')`,
          [photoId],
        );
        if (!rowCount) return;
        await wait(100);
      }
      throw new Error(`photo ${photoId} was never processed`);
    },

    /** As if the minute of commenting had passed for this person. */
    async forgetFlood(userId: string): Promise<void> {
      await counters.del(`media:comments:${userId}`);
    },

    /** Every pending cleanup, now. */
    async cleanUp(): Promise<void> {
      await service.get(Cleanup).cleanAll(undefined, '0 seconds');
    },

    /** As Contas announces it. Perfil takes the profile away too. */
    async deleteAccount(userId: string): Promise<void> {
      withProfile.delete(userId);
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    async stop() {
      media.close();
      counters.destroy();
      await service.close();
      youtube.close();
      await Promise.all([
        cassandra.stop(),
        postgres.stop(),
        redis.stop(),
        kafka.stop(),
        files.stop(),
        fakeProfiles.stop(),
        fakeFriends.stop(),
        fakeEvents.stop(),
      ]);
    },
  };
  return testMedia;
}

export type TestMedia = Awaited<ReturnType<typeof startMedia>>;

/** A small photo as a camera makes it: lying on its side, with where it was taken. */
export function photo(width = 640, height = 480): Buffer {
  return (
    cameraPhotos.get(`${width}x${height}`) ?? fail(`call makePhotos first for ${width}x${height}`)
  );
}

const cameraPhotos = new Map<string, Buffer>();

/** Made once, before the tests: sharp works asynchronously. */
export async function makePhotos(...sizes: [number, number][]): Promise<void> {
  for (const [width, height] of [[640, 480], ...sizes] as [number, number][]) {
    const file = await sharp({
      create: { width, height, channels: 3, background: '#3366cc' },
    })
      .jpeg()
      .withExif({ IFD0: { Make: 'Orkult test camera' }, IFD3: { GPSLatitudeRef: 'S' } })
      .withMetadata({ orientation: 6 })
      .toBuffer();
    cameraPhotos.set(`${width}x${height}`, file);
  }
}

function fail(message: string): never {
  throw new Error(message);
}

/** Where a photo goes: an album by its id, or the owner's album of scraps. */
export const SCRAPS_ALBUM = { scrapsAlbum: true } as const;
export type Into = string | typeof SCRAPS_ALBUM | { eventId: string };

export function uploadInto(into: Into): StartUploadRequest['into'] {
  if (typeof into === 'string') return { $case: 'albumId', value: into };
  if ('eventId' in into) return { $case: 'eventId', value: into.eventId };
  return { $case: 'scrapsAlbum', value: true };
}
