import type { Orkult } from '@orkult/app-sdk';
import type { Game, Score } from './rules.ts';

const SERVER = import.meta.env.PUBLIC_GAME_SERVER ?? 'http://127.0.0.1:4705';

/** Why the server did not do it, as it says. */
export class GameError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(reason);
    this.reason = reason;
    this.name = 'GameError';
  }
}

/** What each refusal of the server tells the player. */
const PROBLEMS: Record<string, string> = {
  expired: 'O jogo está sendo aberto de novo. Recarregue a página.',
  notFriends: 'Só dá para desafiar amigos.',
  tooMany: 'Você já tem jogos demais em andamento: termine algum antes.',
  notYourTurn: 'Não é a sua vez.',
  taken: 'Essa casa já foi marcada.',
  over: 'Esse jogo já acabou.',
  none: 'Esse jogo não existe.',
};

export function gameProblemOf(error: unknown): string {
  return (
    (error instanceof GameError && PROBLEMS[error.reason]) ||
    'O servidor do jogo não respondeu. Tente de novo daqui a pouco.'
  );
}

/** The server of the game, as the player whose token this is. */
export function gameServer(orkult: Orkult) {
  async function call<Body>(
    path: string,
    init: { method?: 'GET' | 'POST'; body?: unknown } = {},
  ): Promise<Body & { created: boolean }> {
    const response = await fetch(`${SERVER}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        authorization: `Bearer ${orkult.token}`,
        ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const body = (await response.json().catch(() => ({}))) as Body & { error?: string };
    if (!response.ok) throw new GameError(body.error ?? 'unavailable');
    return { ...body, created: response.status === 201 };
  }

  return {
    games: async () => (await call<{ games: Game[] }>('/games')).games,
    game: async (id: number) => (await call<{ game: Game }>(`/games/${id}`)).game,
    /** A new game with this friend, or the one the two already have going on. */
    challenge: (opponentId: string) =>
      call<{ game: Game }>('/games', { method: 'POST', body: { opponentId } }),
    move: async (id: number, cell: number) =>
      (await call<{ game: Game }>(`/games/${id}/moves`, { method: 'POST', body: { cell } })).game,
    score: async (userId: string) => (await call<{ score: Score }>(`/scores/${userId}`)).score,
  };
}

export type GameServer = ReturnType<typeof gameServer>;
