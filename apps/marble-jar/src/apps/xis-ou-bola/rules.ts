// The rules of tic-tac-toe, the same for the page and the server: the server decides, the page
// only shows what it may try.

export type Mark = 'x' | 'o';
/** Nine cells, row by row: "x", "o" or "-" for an empty one. */
export type Board = string;
export type Status = 'playing' | 'x' | 'o' | 'draw';

export const EMPTY: Board = '---------';

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
] as const;

export function isBoard(value: unknown): value is Board {
  return typeof value === 'string' && /^[xo-]{9}$/.test(value);
}

/** Who has three in a line, a draw when the board is full, or still playing. */
export function statusOf(board: Board): Status {
  for (const [a, b, c] of LINES) {
    const mark = board[a];
    if ((mark === 'x' || mark === 'o') && mark === board[b] && mark === board[c]) return mark;
  }
  return board.includes('-') ? 'playing' : 'draw';
}

/** The three cells that won, to light them up; none while nobody has won. */
export function winningLine(board: Board): readonly number[] {
  return (
    LINES.find(([a, b, c]) => board[a] !== '-' && board[a] === board[b] && board[a] === board[c]) ??
    []
  );
}

/** The board after this mark takes this cell, or null when the cell is taken or not one. */
export function play(board: Board, cell: number, mark: Mark): Board | null {
  if (!Number.isInteger(cell) || cell < 0 || cell > 8 || board[cell] !== '-') return null;
  return board.slice(0, cell) + mark + board.slice(cell + 1);
}

export function other(mark: Mark): Mark {
  return mark === 'x' ? 'o' : 'x';
}

/** A player as the server keeps them: who Orkult says they are. */
export type Player = { userId: string; name: string };

/** A game as the server sends it. */
export type Game = {
  id: number;
  x: Player;
  o: Player;
  board: Board;
  turn: Mark;
  status: Status;
  updatedAt: number;
};

/** Each person's wins, losses and draws. */
export type Score = { wins: number; losses: number; draws: number };
