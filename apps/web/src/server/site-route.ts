import 'server-only';
import { status } from '@grpc/grpc-js';
import { getAccount } from '@/features/account/session.ts';
import { readSettings } from './settings.ts';

/** A request the page should never have sent. */
class InvalidRequest extends Error {}

export function invalidRequest(): never {
  throw new InvalidRequest('Invalid request');
}

/**
 * The work of a request made by the page itself, for whoever is signed in. A request from another site is refused,
 * and so is one without a session; a service away or a request out of rule gets its own status,
 * for the page to try again or give up.
 */
export async function siteRoute(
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

/** The longest chat line, four bytes a letter, with room for the rest: no request is bigger. */
const MOST_BODY_BYTES = 16 * 1024;

/** The JSON body, read only up to the size a request can have; anything else is empty. */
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

function siteOrigin(): string {
  return new URL(readSettings().SITE_URL).origin;
}

function answer(body: unknown, code: number): Response {
  return Response.json(body, { status: code, headers: { 'cache-control': 'no-store' } });
}
