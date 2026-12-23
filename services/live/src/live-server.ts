import type { IncomingMessage, ServerResponse } from 'node:http';
import { SESSION_COOKIE } from '@orkult/contracts/account-rules';
import { LIVE_KEEP_COUNT, LIVE_KEEP_SECONDS, readLiveNotice } from '@orkult/contracts/live';
import { createInsideServer } from '@orkult/identity';
import type { Channels } from './channels.js';
import { isAfter, readStreamId, recentId, type StreamId, writeStreamId } from './stream-ids.js';

/** Keeps quiet connections open through proxies, and moves the page's place forward. */
const HEARTBEAT_MS = 20_000;
/** No notice still on its way is older than this. */
const ON_THE_WAY_MS = 1_000;
/** A page that just opened may have been drawn a few seconds before it connected. */
const PAGE_DRAWN_WITHIN_MS = 5_000;
/** Then the page connects again, and the session is checked again. */
const LONGEST_CONNECTION_MS = 30 * 60 * 1_000;
/** How long the browser waits before connecting again. */
const RETRY_MS = 3_000;
/** Pages one person may have open at once, here. */
const MOST_PAGES = 10;

export type WhoIs = (sessionToken: string) => Promise<string | undefined>;

/**
 * GET /live: a request that never ends, through which the page receives its person's notices.
 * Each notice carries its stream id. A page that connects again says the last id it got, and
 * receives what came after it; when that may be lost, it is told to start again from the
 * services themselves.
 */
export function createLiveServer(channels: Channels, whoIs: WhoIs) {
  const pagesOpen = new Map<string, number>();

  async function open(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.method !== 'GET' || request.url?.split('?')[0] !== '/live') {
      return void response.writeHead(404).end();
    }
    const token = cookieOf(request, SESSION_COOKIE);
    const userId = token ? await whoIs(token) : undefined;
    if (!userId) return void response.writeHead(401).end();
    if ((pagesOpen.get(userId) ?? 0) >= MOST_PAGES) return void response.writeHead(429).end();

    // Counted at once, and let go however the page ends: closed, failed or never started.
    pagesOpen.set(userId, (pagesOpen.get(userId) ?? 0) + 1);
    const ending: (() => unknown)[] = [];
    let closed = false;
    /** What to undo when the page ends; at once, if it already has. */
    const onEnd = (undo: () => unknown) => (closed ? void undo() : void ending.push(undo));
    const close = () => {
      if (closed) return;
      closed = true;
      const left = (pagesOpen.get(userId) ?? 1) - 1;
      if (left > 0) pagesOpen.set(userId, left);
      else pagesOpen.delete(userId);
      for (const end of ending) end();
    };
    response.on('close', close);
    // A page that went away while its session was checked has already closed.
    if (request.socket.destroyed) close();
    try {
      await stream(userId, request, response, onEnd);
    } catch (error) {
      close();
      throw error;
    }
  }

  async function stream(
    userId: string,
    request: IncomingMessage,
    response: ServerResponse,
    onEnd: (undo: () => unknown) => void,
  ): Promise<void> {
    const now = await channels.now();
    let sent =
      readStreamId(header(request, 'last-event-id')) ?? recentId(now, PAGE_DRAWN_WITHIN_MS);
    let replaying = true;
    const waiting: { id: string; notice: string }[] = [];
    const send = (id: string, notice: string) => {
      const streamId = readStreamId(id);
      const known = readLiveNotice(notice);
      if (!streamId || !known || !isAfter(streamId, sent)) return;
      sent = streamId;
      response.write(`id: ${id}\nevent: notice\ndata: ${JSON.stringify(known)}\n\n`);
    };

    const stopListening = await channels.listen(userId, (id, notice) => {
      if (replaying) waiting.push({ id, notice });
      else send(id, notice);
    });
    onEnd(stopListening);
    response.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Accel-Buffering': 'no',
    });
    response.write(`retry: ${RETRY_MS}\n\n`);

    // Listening first, reading what was kept after: a notice in between arrives both ways, once.
    const kept = await channels.kept(userId);
    if (mayHaveLost(sent, kept, now)) {
      // The page reads everything again after this, so what is already here is in what it reads.
      sent = [...kept, ...waiting]
        .map(({ id }) => readStreamId(id))
        .reduce<StreamId>(
          (newest, id) => (id && isAfter(id, newest) ? id : newest),
          recentId(now, ON_THE_WAY_MS),
        );
      response.write(`id: ${writeStreamId(sent)}\nevent: reset\ndata: {}\n\n`);
    }
    for (const { id, notice } of [...kept, ...waiting]) send(id, notice);
    replaying = false;

    const heartbeat = setInterval(async () => {
      const place = await channels.now().then(
        (time) => recentId(time, ON_THE_WAY_MS),
        () => undefined,
      );
      if (place && isAfter(place, sent)) sent = place;
      response.write(`id: ${writeStreamId(sent)}\nevent: ping\ndata: {}\n\n`);
    }, HEARTBEAT_MS);
    const longest = setTimeout(() => response.end(), LONGEST_CONNECTION_MS);
    onEnd(() => clearInterval(heartbeat));
    onEnd(() => clearTimeout(longest));
  }

  return createInsideServer((request, response) => {
    open(request, response).catch(() => {
      // Contas or Redis did not answer: the browser tries again by itself.
      if (!response.headersSent) response.writeHead(503).end();
      else response.end();
    });
  });
}

/**
 * The stream lives ten minutes after its last notice and keeps about two hundred: a page
 * away longer than that, or that missed more, cannot be told what it missed.
 */
function mayHaveLost(since: StreamId, kept: { id: string }[], now: number): boolean {
  if (since.ms < BigInt(now - LIVE_KEEP_SECONDS * 1_000)) return true;
  const oldest = readStreamId(kept[0]?.id);
  return kept.length >= LIVE_KEEP_COUNT && oldest !== undefined && isAfter(oldest, since);
}

function header(request: IncomingMessage, name: string): string | undefined {
  const value = request.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function cookieOf(request: IncomingMessage, name: string): string | undefined {
  for (const part of (header(request, 'cookie') ?? '').split(';')) {
    const [key, ...value] = part.trim().split('=');
    if (key === name) return decodeURIComponent(value.join('='));
  }
  return undefined;
}
