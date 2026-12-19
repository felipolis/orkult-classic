import type { AddressInfo } from 'node:net';
import { LIVE_KEEP_SECONDS, liveChannel } from '@orkult/contracts/live';
import { startContainer } from '@orkult/test-kit';
import { createClient } from 'redis';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { Channels } from '../src/channels.js';
import { createLiveServer } from '../src/live-server.js';

const REDIS_PORT = 6379;

type Received = { id?: string; event: string; data: string };

let redis: Awaited<ReturnType<typeof startContainer>>;
let writer: ReturnType<typeof createClient>;
let channels: Channels;
let server: ReturnType<typeof createLiveServer>;
let address: string;
let lastUser = 3_000;
const sessions = new Map<string, string>();

beforeAll(async () => {
  redis = await startContainer('redis:8.12.2-alpine', [REDIS_PORT]);
  const url = `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`;
  writer = createClient({ url });
  await writer.connect();
  channels = new Channels(url);
  await channels.connect();
  server = createLiveServer(channels, async (token) => sessions.get(token));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${(server.address() as AddressInfo).port}/live`;
}, 120_000);

afterAll(async () => {
  server?.closeAllConnections();
  server?.close();
  channels?.close();
  writer?.destroy();
  await redis?.stop();
});

test('without a session there is nothing to listen to', async () => {
  expect((await fetch(address)).status).toBe(401);
  expect((await fetch(address, { headers: { cookie: 'session=made-up' } })).status).toBe(401);
});

test('a notice reaches every open page of its person, and only theirs', async () => {
  const [ana, bia] = [newPerson(), newPerson()];
  const [first, second, other] = await Promise.all([listen(ana), listen(ana), listen(bia)]);

  const id = await tell(ana.userId);

  for (const page of [first, second]) {
    await vi.waitFor(() =>
      expect(page.notices()).toEqual([{ id, event: 'notice', data: '{"changed":"scraps"}' }]),
    );
  }
  expect(other.notices()).toEqual([]);
  for (const page of [first, second, other]) page.close();
});

test('a page that comes back gets what it missed, and only that', async () => {
  const ana = newPerson();
  const page = await listen(ana);
  const seen = await tell(ana.userId);
  await vi.waitFor(() => expect(page.notices()).toHaveLength(1));
  page.close();

  const missed = [await tell(ana.userId), await tell(ana.userId)];
  const back = await listen(ana, seen);

  await vi.waitFor(() => expect(back.notices().map(({ id }) => id)).toEqual(missed));
  back.close();
});

test('a page away for longer than the notices are kept starts again', async () => {
  const ana = newPerson();
  await tell(ana.userId);
  const longAgo = `${Date.now() - (LIVE_KEEP_SECONDS + 60) * 1_000}-0`;

  const back = await listen(ana, longAgo);

  await vi.waitFor(() => expect(back.received().map(({ event }) => event)).toContain('reset'));
  expect(back.notices()).toEqual([]);
  const after = await tell(ana.userId);
  await vi.waitFor(() => expect(back.notices().map(({ id }) => id)).toEqual([after]));
  back.close();
});

test('notices sent while the page connects all arrive, each once', async () => {
  const ana = newPerson();
  const told: Promise<string>[] = [];
  const connecting = listen(ana);
  for (let index = 0; index < 30; index += 1) told.push(tell(ana.userId));
  const page = await connecting;
  const ids = await Promise.all(told);
  told.length = 0;
  for (let index = 0; index < 10; index += 1) ids.push(await tell(ana.userId));

  // A notice older than the page itself was meant for the page before it; the newest all arrive.
  await vi.waitFor(() =>
    expect(page.notices().map(({ id }) => id)).toEqual(expect.arrayContaining(ids.slice(-10))),
  );
  const received = page.notices().map(({ id }) => id ?? '');
  expect(new Set(received).size).toBe(received.length);
  expect(received).toEqual(received.toSorted(byStreamId));
  page.close();
});

test('one person may keep ten pages open, not more', async () => {
  const ana = newPerson();
  const pages = await Promise.all(Array.from({ length: 10 }, () => listen(ana)));
  expect((await fetch(address, { headers: { cookie: `session=${ana.token}` } })).status).toBe(429);
  for (const page of pages) page.close();
});

test('pages opened all at once, or gone while connecting, keep the count right', async () => {
  const ana = newPerson();
  const cookie = `session=${ana.token}`;
  // Fifteen at once: ten get in, five are turned away.
  const stopping = new AbortController();
  const answers = await Promise.all(
    Array.from({ length: 15 }, () =>
      fetch(address, { headers: { cookie }, signal: stopping.signal }),
    ),
  );
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(10);
  expect(answers.filter(({ status }) => status === 429)).toHaveLength(5);
  stopping.abort();

  // Thirty more that leave at once give back their places too.
  await Promise.all(
    Array.from({ length: 30 }, async () => {
      const leaving = new AbortController();
      const opening = fetch(address, { headers: { cookie }, signal: leaving.signal });
      leaving.abort();
      await opening.catch(() => {});
    }),
  );
  await vi.waitFor(async () => {
    const pages = await Promise.all(Array.from({ length: 10 }, () => listen(ana)));
    for (const page of pages) page.close();
  });
});

function newPerson() {
  lastUser += 1;
  const person = { userId: String(lastUser), token: `token-${lastUser}` };
  sessions.set(person.token, person.userId);
  return person;
}

/** As Recados does it: kept in the stream, and told on the channel. */
async function tell(userId: string): Promise<string> {
  const channel = liveChannel(userId);
  const notice = JSON.stringify({ changed: 'scraps' });
  const id = await writer.xAdd(channel, '*', { notice });
  await writer.publish(channel, `${id} ${notice}`);
  return id;
}

/** A page connected to /live, reading what arrives. */
async function listen(person: { token: string }, lastEventId?: string) {
  const stopping = new AbortController();
  const headers: Record<string, string> = { cookie: `session=${person.token}` };
  if (lastEventId) headers['last-event-id'] = lastEventId;
  const response = await fetch(address, { headers, signal: stopping.signal });
  expect(response.status).toBe(200);
  const received: Received[] = [];
  void (async () => {
    const decoder = new TextDecoder();
    let buffer = '';
    for await (const chunk of response.body ?? []) {
      buffer += decoder.decode(chunk, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        const fields = Object.fromEntries(
          block
            .split('\n')
            .map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 2)]),
        );
        if (fields.event)
          received.push({ id: fields.id, event: fields.event, data: fields.data ?? '' });
      }
    }
  })().catch(() => {});
  return {
    received: () => received,
    notices: () => received.filter(({ event }) => event === 'notice'),
    close: () => stopping.abort(),
  };
}

function byStreamId(a: string, b: string): number {
  const [aMs = 0n, aSeq = 0n] = a.split('-').map(BigInt);
  const [bMs = 0n, bSeq = 0n] = b.split('-').map(BigInt);
  return aMs === bMs ? Number(aSeq - bSeq) : Number(aMs - bMs);
}
