import type { Orkult, Person } from '@orkult/app-sdk';
import '../shared/app.css';
import './xis-ou-bola.css';
import { type App, firstName, note, personLink, problemOf, startApp } from '../shared/app.ts';
import { h, show } from '../shared/dom.ts';
import { friendPicker } from '../shared/friend-picker.ts';
import { type GameServer, gameProblemOf, gameServer } from './api.ts';
import { type Game, type Mark, type Player, type Score, winningLine } from './rules.ts';

/** How often a board waiting for the other's move asks the server again. */
const POLL_MS = 3_000;

type Table = App & { server: GameServer; viewer: Person; owner: Person; friends: Person[] };

const app = startApp();
if (app) void open(app);

/** Who plays, and the games or the challenge, depending on whose page this is. */
async function open(app: App): Promise<void> {
  try {
    const [[viewer], [owner], friends] = await Promise.all([
      app.orkult.people('viewer'),
      app.orkult.people('owner'),
      app.orkult.people('viewerFriends'),
    ]);
    if (!viewer || !owner) throw new Error('No viewer or owner');
    const table: Table = { ...app, server: gameServer(app.orkult), viewer, owner, friends };
    if (!viewer.hasApp) {
      show(
        app.root,
        h('h1', {}, 'Xis ou Bola'),
        note('Para jogar, adicione o Xis ou Bola pelo diretório de aplicativos do orkult.'),
      );
      return;
    }
    await lobby(table);
  } catch (error) {
    show(app.root, h('h1', {}, 'Xis ou Bola'), note(problemOf(error), true));
  }
}

/**
 * The player's games, theirs to play first, the score and a challenge; on a friend's page, a
 * challenge to that friend.
 */
async function lobby(table: Table, message?: HTMLElement): Promise<void> {
  const { server, root, viewer, owner, friends } = table;
  const own = viewer.userId === owner.userId;
  let games: Game[];
  let score: Score;
  try {
    [games, score] = await Promise.all([server.games(), server.score(owner.userId)]);
  } catch (error) {
    show(root, h('h1', {}, 'Xis ou Bola'), note(gameProblemOf(error), true));
    return;
  }
  const going = games.filter((game) => game.status === 'playing');
  const mine = going.filter((game) => turnOf(game).userId === viewer.userId);
  const theirs = going.filter((game) => turnOf(game).userId !== viewer.userId);
  const finished = games.filter((game) => game.status !== 'playing');
  const challenge = h('div', { className: 'challenge' });
  const ownerIsFriend = friends.some((friend) => friend.userId === owner.userId);

  show(
    root,
    h('h1', {}, own ? 'Xis ou Bola' : `Xis ou Bola com ${firstName(owner)}`),
    message,
    scoreLine(score, own ? 'Você' : firstName(owner)),
    own
      ? h(
          'div',
          { className: 'actions top' },
          h(
            'button',
            {
              className: 'button',
              attrs: { type: 'button' },
              on: { click: () => pickOpponent(table, challenge) },
            },
            'desafiar um amigo',
          ),
        )
      : ownerIsFriend
        ? h(
            'div',
            { className: 'actions top' },
            h(
              'button',
              {
                className: 'button',
                attrs: { type: 'button' },
                on: { click: () => void startWith(table, owner, challenge) },
              },
              `desafiar ${firstName(owner)}`,
            ),
          )
        : h('p', { className: 'muted' }, `Só amigos de ${firstName(owner)} podem desafiar.`),
    challenge,
    gameList(table, 'Sua vez', mine, 'Nenhum jogo esperando por você.'),
    gameList(table, 'Esperando o amigo', theirs, 'Nenhum.'),
    finished.length > 0 && gameList(table, 'Jogos que acabaram', finished, ''),
  );
}

function scoreLine(score: Score, who: string): HTMLElement {
  return h(
    'p',
    { className: 'score-line' },
    h('strong', {}, who),
    ': ',
    h('span', { className: 'wins' }, `${score.wins} ${score.wins === 1 ? 'vitória' : 'vitórias'}`),
    ' · ',
    `${score.losses} ${score.losses === 1 ? 'derrota' : 'derrotas'}`,
    ' · ',
    `${score.draws} ${score.draws === 1 ? 'empate' : 'empates'}`,
  );
}

function pickOpponent(table: Table, into: HTMLElement): void {
  show(
    into,
    friendPicker({
      friends: table.friends,
      most: 1,
      action: 'desafiar',
      onPick: ([friend]) => {
        if (friend) void startWith(table, friend, into);
      },
    }),
  );
}

/** A new game with a friend, who gets a message asking them to play; or the one already going on. */
async function startWith(table: Table, friend: Person, into: HTMLElement): Promise<void> {
  let started: Awaited<ReturnType<GameServer['challenge']>>;
  try {
    started = await table.server.challenge(friend.userId);
  } catch (error) {
    show(into, note(gameProblemOf(error), true));
    return;
  }
  if (started.created) {
    await table.orkult
      .sendMessage({
        recipientIds: [friend.userId],
        title: 'Bora uma partida de Xis ou Bola?',
        body: 'Te desafiei no Xis ou Bola! Eu comecei com o X: abre o aplicativo e faz a sua jogada.',
      })
      .catch(() => undefined);
  }
  board(table, started.game);
}

function gameList(table: Table, title: string, games: Game[], empty: string): HTMLElement {
  const { viewer } = table;
  return h(
    'section',
    {},
    h('h2', {}, `${title} (${games.length})`),
    games.length === 0
      ? h('p', { className: 'muted' }, empty)
      : h(
          'ul',
          { className: 'rows games' },
          ...games.map((game) => {
            const rival = rivalOf(game, viewer.userId);
            return h(
              'li',
              {},
              miniBoard(game),
              h('span', { className: 'who' }, 'contra ', h('strong', {}, rival.name)),
              h('span', { className: 'muted' }, outcomeOf(game, viewer.userId)),
              h(
                'button',
                {
                  className: 'link-button',
                  attrs: { type: 'button' },
                  on: { click: () => board(table, game) },
                },
                game.status === 'playing' ? 'abrir' : 'ver',
              ),
            );
          }),
        ),
  );
}

/**
 * One game: the board, whose turn it is, and, while the other is to play, a look at the server
 * every few seconds until they do.
 */
function board(table: Table, first: Game): void {
  const { server, root, viewer, orkult } = table;
  let game = first;
  let timer: ReturnType<typeof setInterval> | undefined;
  const status = h('p', { className: 'turn', attrs: { role: 'status' } });
  const problem = h('div');
  const rival = rivalOf(game, viewer.userId);
  const rivalPerson = table.friends.find((friend) => friend.userId === rival.userId);
  // A new game with the same friend, once this one is over; never with someone no longer a friend.
  const again = h(
    'button',
    {
      className: 'button',
      attrs: { type: 'button' },
      on: {
        click: () => {
          if (rivalPerson) void startWith(table, rivalPerson, problem);
        },
      },
    },
    'jogar de novo',
  );
  const cells = Array.from({ length: 9 }, (_, cell) =>
    h('button', {
      className: 'cell',
      attrs: { type: 'button', 'aria-label': `Casa ${cell + 1}` },
      on: { click: () => void play(cell) },
    }),
  );

  function mine(): Mark {
    return game.x.userId === viewer.userId ? 'x' : 'o';
  }

  function draw(): void {
    const winners = new Set(winningLine(game.board));
    const myTurn = game.status === 'playing' && game.turn === mine();
    for (const [cell, button] of cells.entries()) {
      const mark = game.board[cell] ?? '-';
      button.textContent = mark === '-' ? '' : mark.toUpperCase();
      button.className = `cell${mark === '-' ? '' : ` ${mark}`}${winners.has(cell) ? ' won' : ''}`;
      button.disabled = !myTurn || mark !== '-';
      button.setAttribute(
        'aria-label',
        `Casa ${cell + 1}${mark === '-' ? '' : `: ${mark.toUpperCase()}`}`,
      );
    }
    show(
      status,
      myTurn ? `Sua vez: você joga com ${mine().toUpperCase()}.` : outcomeOf(game, viewer.userId),
    );
    again.hidden = game.status === 'playing' || !rivalPerson;
    if (game.status === 'playing' && !myTurn) watch();
    else stopWatching();
  }

  function watch(): void {
    timer ??= setInterval(() => {
      server
        .game(game.id)
        .then((latest) => {
          if (latest.board === game.board && latest.status === game.status) return;
          game = latest;
          draw();
        })
        .catch(() => undefined);
    }, POLL_MS);
  }

  function stopWatching(): void {
    clearInterval(timer);
    timer = undefined;
  }

  async function play(cell: number): Promise<void> {
    show(problem);
    for (const button of cells) button.disabled = true;
    try {
      game = await server.move(game.id, cell);
    } catch (error) {
      show(problem, note(gameProblemOf(error), true));
      game = await server.game(game.id).catch(() => game);
      draw();
      return;
    }
    draw();
    // Only a win is news for the friends; the day's limit or updates turned off change nothing.
    if (game.status === mine()) {
      await orkult
        .postActivity(`venceu ${firstName(rivalOf(game, viewer.userId))} no Xis ou Bola`)
        .catch(() => undefined);
    }
  }

  show(
    root,
    h('h1', {}, 'Xis ou Bola'),
    h(
      'p',
      { className: 'players' },
      h('span', { className: 'x' }, 'X'),
      ' ',
      game.x.userId === viewer.userId ? 'você' : nameOf(orkult, game.x, rivalPerson),
      ' contra ',
      h('span', { className: 'o' }, 'O'),
      ' ',
      game.o.userId === viewer.userId ? 'você' : nameOf(orkult, game.o, rivalPerson),
    ),
    problem,
    h('div', { className: 'board', attrs: { role: 'group', 'aria-label': 'Tabuleiro' } }, ...cells),
    status,
    h(
      'div',
      { className: 'actions' },
      h(
        'button',
        {
          className: 'link-button',
          attrs: { type: 'button' },
          on: {
            click: () => {
              stopWatching();
              void lobby(table);
            },
          },
        },
        '« voltar aos jogos',
      ),
      again,
    ),
  );
  draw();
}

/** A rival's name, linking to their profile when they are a friend. */
function nameOf(orkult: Orkult, player: Player, friend: Person | undefined): HTMLElement | string {
  return friend?.userId === player.userId ? personLink(orkult, friend) : player.name;
}

function turnOf(game: Game): Player {
  return game.turn === 'x' ? game.x : game.o;
}

function rivalOf(game: Game, userId: string): Player {
  return game.x.userId === userId ? game.o : game.x;
}

/** How a game stands, for this player. */
function outcomeOf(game: Game, userId: string): string {
  const mark: Mark = game.x.userId === userId ? 'x' : 'o';
  if (game.status === 'draw') return 'Deu velha: empate!';
  if (game.status === mark) return 'Você venceu!';
  if (game.status !== 'playing') return `${firstName(rivalOf(game, userId))} venceu.`;
  return game.turn === mark ? 'Sua vez.' : `Vez de ${firstName(rivalOf(game, userId))}.`;
}

/** The board small, in a list of games. */
function miniBoard(game: Game): HTMLElement {
  return h(
    'span',
    { className: 'mini', attrs: { 'aria-hidden': 'true' } },
    ...[...game.board].map((mark) =>
      h('span', { className: mark === '-' ? '' : mark }, mark === '-' ? '' : mark.toUpperCase()),
    ),
  );
}
