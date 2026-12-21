import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { AccountEvent, PersonErased } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import {
  type EventDraft,
  type EventsServer,
  EventsService,
  type GetEventRequest,
  Privacy,
} from '@orkult/contracts/events';
import { EventsAnnouncement } from '@orkult/contracts/events-announcements';
import { type FriendsServer, FriendsService, Relation } from '@orkult/contracts/friends';
import { runService } from '@orkult/service-kit';
import {
  freePort,
  startContainer,
  startFakeService,
  startKafka,
  startPostgres,
  watchOutbox,
} from '@orkult/test-kit';
import { EventsModule } from '../../src/events.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;
export const TIME_ZONE = 'America/Sao_Paulo';

/** What the fake Nominatim answers for an address: a point, nothing, or a refusal. */
type Answer = { lat: number; lon: number } | 'nothing' | 'refused' | 'broken';

/** A day from today, where the events happen, as YYYY-MM-DD. */
export function dayFromToday(days: number): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date());
  const day = new Date(`${today}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function draft(changes: Partial<EventDraft> = {}): EventDraft {
  return {
    title: 'Churrasco de fim de ano',
    privacy: Privacy.PRIVACY_OPEN,
    date: dayFromToday(7),
    time: '13:00',
    timeZone: TIME_ZONE,
    address: '',
    details: 'Traga [b]carne[/b] [:)]',
    ...changes,
  };
}

/**
 * The real service, with a Postgres, a Redis and a Kafka of its own. Amigos is played by the
 * test, from who is whose friend and who ignores whom; Nominatim is a small server of its own,
 * so no test asks the real one.
 */
export async function startEventos() {
  const friendships = new Set<string>();
  const ignores = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join(':');
  const ignored = (a: string, b: string) => ignores.has(`${a}:${b}`) || ignores.has(`${b}:${a}`);
  let amigosAnswers = true;
  const unlessDown = <Reply>(reply: () => Reply): Promise<Reply> =>
    amigosAnswers ? Promise.resolve(reply()) : Promise.reject(new Error('Amigos is down'));

  const places = new Map<string, Answer>();
  const asked: { q: string; userAgent: string }[] = [];
  const nominatim = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://nominatim');
    const q = url.searchParams.get('q') ?? '';
    asked.push({ q, userAgent: request.headers['user-agent'] ?? '' });
    const answer = places.get(q) ?? 'nothing';
    if (answer === 'refused' || answer === 'broken') {
      response.writeHead(answer === 'refused' ? 403 : 500).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify(
        answer === 'nothing' ? [] : [{ lat: String(answer.lat), lon: String(answer.lon) }],
      ),
    );
  });
  await new Promise<void>((resolve) => nominatim.listen(0, '127.0.0.1', resolve));

  const [postgres, redis, kafka, amigos] = await Promise.all([
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka('accounts', 'accounts.erasures'),
    startFakeService<FriendsServer>(FriendsService, {
      closeFriends: ({ userId, among }) =>
        unlessDown(() => ({
          userIds: among.filter((id) => friendships.has(pair(userId, id)) && !ignored(userId, id)),
        })),
      getRelation: ({ viewerId, ownerId }) =>
        unlessDown(() => ({
          relation: friendships.has(pair(viewerId, ownerId))
            ? Relation.RELATION_FRIEND
            : Relation.RELATION_NONE,
          ownerIgnoresViewer: ignores.has(`${ownerId}:${viewerId}`),
          viewerIgnoresOwner: ignores.has(`${viewerId}:${ownerId}`),
          pending: 0,
        })),
    }),
  ]);
  const database = postgres.pool;
  const outbox = await watchOutbox(database);
  const address = `127.0.0.1:${await freePort()}`;
  Object.assign(process.env, {
    DATABASE_URL: postgres.url,
    REDIS_URL: `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`,
    KAFKA_BROKERS: kafka.address,
    GRPC_ADDRESS: address,
    FRIENDS_ADDRESS: amigos.address,
    GEOCODING: 'on',
    NOMINATIM_URL: `http://127.0.0.1:${(nominatim.address() as AddressInfo).port}`,
  });

  const service = await runService(EventsModule, [EventsService]);
  const receipts = await kafka.watch('accounts.erasures');
  const events = connectTo<EventsServer>(EventsService, address, DEADLINE_MS);
  let lastId = 1000;

  return {
    database,
    ...events.calls,
    /** Reads an event as its album or edit page do; `opened` as its own page does. */
    getEvent: (request: Omit<GetEventRequest, 'opened'> & { opened?: boolean }) =>
      events.calls.getEvent({ opened: false, ...request }),
    places,
    asked,

    newPerson(): string {
      lastId += 1;
      return String(lastId);
    },

    befriend(a: string, b: string) {
      friendships.add(pair(a, b));
    },

    ignore(by: string, whom: string) {
      ignores.add(`${by}:${whom}`);
    },

    amigosDown(down: boolean) {
      amigosAnswers = !down;
    },

    /** Makes an event, and says its id. */
    async made(ownerId: string, changes: Partial<EventDraft> = {}, guestIds: string[] = []) {
      const { outcome } = await events.calls.createEvent({
        ownerId,
        draft: draft(changes),
        guestIds,
      });
      if (outcome?.$case !== 'eventId') throw new Error(`Not made: ${JSON.stringify(outcome)}`);
      return outcome.value;
    },

    /** Moves an event to a day already over, as time does. */
    async pass(eventId: string) {
      await database.query(
        `UPDATE events SET starts_on = (now() AT TIME ZONE time_zone)::date - 2 WHERE id = $1`,
        [eventId],
      );
    },

    /** As Contas announces it. */
    async deleteAccount(userId: string): Promise<void> {
      await kafka.send(
        'accounts',
        AccountEvent.encode({ event: { $case: 'deleted', value: { userId } } }).finish(),
      );
    },

    /** The "erased in Eventos" answers sent to Contas since the last time. */
    receipts: () => receipts().map(({ value }) => PersonErased.decode(value)),

    /** What was announced since the last time. */
    async announced() {
      return (await outbox())
        .filter(({ topic }) => topic === 'events')
        .map(({ key, payload }) => ({
          key,
          announcement: EventsAnnouncement.decode(payload).announcement,
        }));
    },

    async stop() {
      events.close();
      await service.close();
      await new Promise((resolve) => nominatim.close(resolve));
      await Promise.all([postgres.stop(), redis.stop(), kafka.stop(), amigos.stop()]);
    },
  };
}

export type Eventos = Awaited<ReturnType<typeof startEventos>>;
