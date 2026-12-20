import 'server-only';
import { status } from '@grpc/grpc-js';
import { Choice, Presence } from '@orkult/contracts/chat';
import { getAccount } from '../account/session.ts';
import { cardsOf } from '../people/person.ts';
import { readSettings } from '../server/settings.ts';
import { chatPersonOf } from './presence.ts';
import type { ChatPerson, ChoiceName, PresenceName } from './shapes.ts';

/** A request the page should never have sent. */
class InvalidRequest extends Error {}

export function invalidRequest(): never {
  throw new InvalidRequest('Invalid chat request');
}

/**
 * The work of a chat request, for whoever is signed in. A request from another site is refused,
 * and so is one without a session; a service away or a request out of rule gets its own status,
 * for the page to try again or give up.
 */
export async function chatRoute(
  request: Request,
  work: (userId: string) => Promise<unknown>,
): Promise<Response> {
  if (request.method !== 'GET' && request.headers.get('origin') !== siteOrigin()) {
    return answer({ error: 'forbidden' }, 403);
  }
  try {
    const account = await getAccount();
    if (!account) return answer({ error: 'signedOut' }, 401);
    return answer(await work(account.userId), 200);
  } catch (error) {
    const code = (error as { code?: unknown }).code;
    if (error instanceof InvalidRequest || code === status.INVALID_ARGUMENT) {
      return answer({ error: 'invalid' }, 400);
    }
    if (code === status.UNAVAILABLE || code === status.DEADLINE_EXCEEDED) {
      return answer({ error: 'unavailable' }, 503);
    }
    throw error;
  }
}

/** The body of a request, as JSON; anything else is an empty object, which nothing accepts. */
/** The longest line, four bytes a letter, with room for the rest: a bigger body is no chat. */
const MOST_BODY_BYTES = 16 * 1024;

/** The JSON body, read only up to the size a chat request can have; anything else is empty. */
export async function readBody(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length') ?? 0) > MOST_BODY_BYTES) return {};
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (let read = await reader.read(); !read.done; read = await reader.read()) {
      size += read.value.byteLength;
      if (size > MOST_BODY_BYTES) {
        await reader.cancel();
        return {};
      }
      chunks.push(read.value);
    }
    const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** These people as the chat shows them, in this order, without whoever has no profile. */
export async function chatPeople(userIds: string[]): Promise<Map<string, ChatPerson>> {
  const cards = userIds.length === 0 ? [] : await cardsOf(userIds);
  return new Map(cards.map((card) => [card.userId, chatPersonOf(card)]));
}

export const PRESENCE_NAMES: Record<Presence, PresenceName> = {
  [Presence.PRESENCE_UNSPECIFIED]: 'offline',
  [Presence.PRESENCE_OFFLINE]: 'offline',
  [Presence.PRESENCE_AVAILABLE]: 'available',
  [Presence.PRESENCE_AWAY]: 'away',
  [Presence.PRESENCE_BUSY]: 'busy',
  [Presence.UNRECOGNIZED]: 'offline',
};

export const CHOICE_NAMES: Record<Choice, ChoiceName> = {
  [Choice.CHOICE_UNSPECIFIED]: 'available',
  [Choice.CHOICE_AVAILABLE]: 'available',
  [Choice.CHOICE_BUSY]: 'busy',
  [Choice.CHOICE_OFFLINE]: 'offline',
  [Choice.UNRECOGNIZED]: 'available',
};

export const CHOICE_OF: Record<ChoiceName, Choice> = {
  available: Choice.CHOICE_AVAILABLE,
  busy: Choice.CHOICE_BUSY,
  offline: Choice.CHOICE_OFFLINE,
};

function siteOrigin(): string {
  return new URL(readSettings().SITE_URL).origin;
}

function answer(body: unknown, code: number): Response {
  return Response.json(body, { status: code, headers: { 'cache-control': 'no-store' } });
}
