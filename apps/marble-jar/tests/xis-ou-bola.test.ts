import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { EMPTY, play, statusOf, winningLine } from '../src/apps/xis-ou-bola/rules.ts';
import { Games } from '../src/apps/xis-ou-bola/server/games.ts';
import { Orkult } from '../src/apps/xis-ou-bola/server/orkult.ts';

const ana = '1';
const bia = '2';
const caio = '3';

describe('rules', () => {
  test('three in a line wins, a full board without one is a draw', () => {
    expect(statusOf('xxx-oo---')).toBe('x');
    expect(statusOf('o--xo-x-o')).toBe('o');
    expect(statusOf('xoxxoooxx')).toBe('draw');
    expect(statusOf(EMPTY)).toBe('playing');
    expect(winningLine('x--x--x--')).toEqual([0, 3, 6]);
  });

  test('a taken cell or one off the board is never played', () => {
    expect(play('x--------', 0, 'o')).toBeNull();
    expect(play(EMPTY, 9, 'x')).toBeNull();
    expect(play(EMPTY, 1.5, 'x')).toBeNull();
    expect(play(EMPTY, 4, 'x')).toBe('----x----');
  });
});

describe('games', () => {
  test('the challenger starts with X, and the two keep one game at a time', () => {
    const games = new Games(':memory:');
    const first = games.start(ana, bia);
    const again = games.start(bia, ana);
    if (first === 'tooMany' || again === 'tooMany') throw new Error('refused');
    expect(first.created).toBe(true);
    expect(again).toEqual({ game: first.game, created: false });
    expect(first.game).toMatchObject({ xId: ana, oId: bia, turn: 'x', status: 'playing' });
    games.close();
  });

  test('only the player whose turn it is plays, and only in the game they are in', () => {
    const games = new Games(':memory:');
    const started = games.start(ana, bia);
    if (started === 'tooMany') throw new Error('refused');
    const { id } = started.game;
    expect(games.move(id, bia, 0)).toBe('notYourTurn');
    expect(games.move(id, caio, 0)).toBe('notYours');
    expect(games.move(id + 1, ana, 0)).toBe('none');
    expect(games.move(id, ana, 0)).toMatchObject({ board: 'x--------', turn: 'o' });
    expect(games.move(id, bia, 0)).toBe('taken');
    games.close();
  });

  test('a win ends the game and counts for both players', () => {
    const games = new Games(':memory:');
    const started = games.start(ana, bia);
    if (started === 'tooMany') throw new Error('refused');
    const { id } = started.game;
    for (const [who, cell] of [
      [ana, 0],
      [bia, 3],
      [ana, 1],
      [bia, 4],
      [ana, 2],
    ] as const) {
      games.move(id, who, cell);
    }
    expect(games.find(id)).toMatchObject({ status: 'x', board: 'xxxoo----' });
    expect(games.move(id, bia, 5)).toBe('over');
    expect(games.scoreOf(ana)).toEqual({ wins: 1, losses: 0, draws: 0 });
    expect(games.scoreOf(bia)).toEqual({ wins: 0, losses: 1, draws: 0 });
    games.close();
  });

  test('lists only the games with the rivals given, as Orkult names the friends now', () => {
    const games = new Games(':memory:');
    games.start(ana, bia);
    games.start(caio, ana);
    expect(games.of(ana, [bia]).map(({ oId }) => oId)).toEqual([bia]);
    expect(games.of(ana, [bia, caio])).toHaveLength(2);
    expect(games.of(ana, [])).toEqual([]);
    games.close();
  });
});

describe('who plays', () => {
  const CARD = 'http://apps.test/xis-ou-bola/card.xml';
  /** What Orkult says the app of each token is. */
  const CARDS: Record<string, string> = {
    ours: CARD,
    named: `${CARD}?developer=1`,
    other: 'http://apps.test/mimos/card.xml',
    disguised: `http://elsewhere.test/card.xml?${CARD}`,
  };
  const api = createServer((request, response) => {
    const card = CARDS[request.headers.authorization?.replace('Bearer ', '') ?? ''];
    response.statusCode = card ? 200 : 401;
    const entry =
      request.url === '/app' ? { cardUrl: card } : [{ userId: ana, name: 'Ana', hasApp: true }];
    response.end(JSON.stringify({ entry }));
  });
  let orkult: Orkult;

  beforeAll(async () => {
    await new Promise<void>((resolve) => api.listen(0, '127.0.0.1', resolve));
    orkult = new Orkult(`http://127.0.0.1:${(api.address() as AddressInfo).port}`, CARD);
  });
  afterAll(() => api.close());

  test.each(['ours', 'named'])('a token of this app opens the game: %s', async (token) => {
    expect((await orkult.seatOf(token))?.player).toEqual({ userId: ana, name: 'Ana' });
  });

  test.each(['other', 'disguised', 'revoked'])('no other token does: %s', async (token) => {
    expect(await orkult.seatOf(token)).toBeNull();
  });
});
