'use client';

/** What a chat request came back with: the answer, or why there is none. */
export type Answered<Body> =
  { ok: true; body: Body } | { ok: false; signedOut: boolean; tryAgain: boolean };

/** One request to the site's chat routes. A fall of the network is "try again". */
export async function askChat<Body>(
  path: string,
  body?: Record<string, unknown>,
): Promise<Answered<Body>> {
  try {
    const response = await fetch(`/api/chat/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    if (response.ok) return { ok: true, body: (await response.json()) as Body };
    return {
      ok: false,
      signedOut: response.status === 401,
      tryAgain: response.status === 503 || response.status === 429 || response.status >= 500,
    };
  } catch {
    return { ok: false, signedOut: false, tryAgain: true };
  }
}
