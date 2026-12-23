// The server of Xis ou Bola: it keeps the games, so neither player decides alone where the other
// played. It knows who plays only from Orkult, through the token the app was opened with.
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import type { Game } from '../rules.ts';
import { Games, type MoveOutcome, type StoredGame } from './games.ts';
import { Orkult, type Seat } from './orkult.ts';

// On one's own computer these come from .env.development; where the site is published, README.md
// says what each becomes. There, whatever takes the HTTPS calls passes them on to this port.
const host = setting('GAME_HOST');
const port = Number(setting('GAME_PORT'));
const siteOrigin = setting('SITE_ORIGIN');
const games = new Games(
  process.env.GAME_DATABASE ?? resolve(import.meta.dirname, '../../../data/xis-ou-bola.sqlite'),
);
const orkult = new Orkult(setting('ORKULT_API'), `${siteOrigin}/xis-ou-bola/card.xml`);

/** A move or a challenge is a few bytes; anything bigger is not one. */
const MOST_BODY = 1_024;

/** What a refused move says to the page, and with which HTTP status. */
const REFUSED: Record<Exclude<MoveOutcome, StoredGame>, number> = {
  none: 404,
  notYours: 403,
  notYourTurn: 409,
  taken: 409,
  over: 409,
};

type Answer = { status: number; body: unknown };

const server = createServer((request, response) => {
  // Only the apps' own pages may call, from the browser of whoever plays.
  response.setHeader('Access-Control-Allow-Origin', siteOrigin);
  response.setHeader('Vary', 'Origin');
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Methods': 'GET, POST',
      'Access-Control-Allow-Headers': 'authorization, content-type',
      'Access-Control-Max-Age': '600',
    });
    response.end();
    return;
  }
  answer(request)
    .then((reply) => send(response, reply))
    .catch((error: unknown) => {
      console.error(error);
      send(response, { status: 502, body: { error: 'unavailable' } });
    });
});

async function answer(request: IncomingMessage): Promise<Answer> {
  const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1];
  if (!token) return { status: 401, body: { error: 'noToken' } };
  const seat = await orkult.seatOf(token);
  if (!seat) return { status: 401, body: { error: 'expired' } };
  const { player, friends } = seat;
  const path = new URL(request.url ?? '/', 'http://game').pathname.split('/').filter(Boolean);
  const method = request.method ?? 'GET';

  // GET /games — the player's games; GET /games/:id — one of them.
  // POST /games {opponentId} — challenges a friend; POST /games/:id/moves {cell} — plays.
  // GET /scores/:userId — someone's wins, losses and draws.
  if (path[0] === 'games' && path.length === 1 && method === 'GET') {
    const listed = games.of(player.userId, [...friends.keys()]);
    return { status: 200, body: { games: listed.flatMap((game) => gameFor(game, seat) ?? []) } };
  }
  if (path[0] === 'games' && path.length === 1 && method === 'POST') {
    const { opponentId } = (await bodyOf(request)) as { opponentId?: unknown };
    if (typeof opponentId !== 'string' || opponentId === player.userId) return invalid();
    // Only a friend, as Orkult says now: never someone the page made up.
    if (!friends.has(opponentId)) return { status: 403, body: { error: 'notFriends' } };
    const started = games.start(player.userId, opponentId);
    if (started === 'tooMany') return { status: 429, body: { error: 'tooMany' } };
    return {
      status: started.created ? 201 : 200,
      body: { game: gameFor(started.game, seat) },
    };
  }
  const id = Number(path[1]);
  if (path[0] === 'games' && Number.isSafeInteger(id)) {
    const stored = games.find(id);
    const game = stored && gameFor(stored, seat);
    if (!game) return { status: 404, body: { error: 'none' } };
    if (path.length === 2 && method === 'GET') return { status: 200, body: { game } };
    if (path.length === 3 && path[2] === 'moves' && method === 'POST') {
      const { cell } = (await bodyOf(request)) as { cell?: unknown };
      if (typeof cell !== 'number') return invalid();
      const outcome = games.move(id, player.userId, cell);
      return typeof outcome === 'string'
        ? { status: REFUSED[outcome], body: { error: outcome } }
        : { status: 200, body: { game: gameFor(outcome, seat) } };
    }
  }
  if (
    path[0] === 'scores' &&
    path.length === 2 &&
    method === 'GET' &&
    /^\d{1,20}$/.test(path[1] ?? '')
  ) {
    return { status: 200, body: { score: games.scoreOf(path[1] as string) } };
  }
  return { status: 404, body: { error: 'none' } };
}

/**
 * A game of the player's, with both names as Orkult says them now; none when the rival is no
 * longer their friend, or left Orkult: that game is not shown, nor played, any more.
 */
function gameFor(game: StoredGame, { player, friends }: Seat): Game | null {
  const { xId, oId, ...rest } = game;
  const seatOf = (userId: string) => (userId === player.userId ? player : friends.get(userId));
  const x = seatOf(xId);
  const o = seatOf(oId);
  if (!x || !o || (x !== player && o !== player)) return null;
  return { ...rest, x, o };
}

function invalid(): Answer {
  return { status: 400, body: { error: 'invalid' } };
}

/** The JSON a page sent, read up to its small limit. */
async function bodyOf(request: IncomingMessage): Promise<unknown> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MOST_BODY) return {};
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) ?? {};
  } catch {
    return {};
  }
}

function send(response: ServerResponse, { status, body }: Answer): void {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(body));
}

/** Without one of them the server does not start, instead of taking a wrong one for right. */
function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is missing`);
  return value;
}

server.listen(port, host, () => console.log(`Xis ou Bola on http://${host}:${port}`));

function stop(): void {
  server.close(() => {
    games.close();
    process.exit(0);
  });
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
