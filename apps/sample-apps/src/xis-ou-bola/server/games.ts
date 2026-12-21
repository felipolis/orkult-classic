import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { EMPTY, type Game, type Mark, play, type Score, statusOf } from '../rules.ts';

/**
 * A game as the server keeps it: who plays by their Orkult id alone. Names come from Orkult each
 * time, so nothing of someone who leaves Orkult stays here but a number no one can see.
 */
export type StoredGame = Omit<Game, 'x' | 'o'> & { xId: string; oId: string };

type Row = {
  id: number;
  x_id: string;
  o_id: string;
  board: string;
  turn: Mark;
  status: Game['status'];
  updated_at: number;
};

/** A player's games on their list: the ones going on and the latest finished. */
const LISTED = 20;
/** Games going on at once, per player. */
export const MOST_PLAYING = 20;

export type MoveOutcome = StoredGame | 'notYours' | 'notYourTurn' | 'taken' | 'over' | 'none';

/** The games, in a SQLite file of their own: who plays, the board, and whose turn it is. */
export class Games {
  private readonly db: DatabaseSync;

  constructor(file: string) {
    mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        x_id TEXT NOT NULL,
        o_id TEXT NOT NULL,
        board TEXT NOT NULL,
        turn TEXT NOT NULL CHECK (turn IN ('x', 'o')),
        status TEXT NOT NULL CHECK (status IN ('playing', 'x', 'o', 'draw')),
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS games_x ON games (x_id, updated_at);
      CREATE INDEX IF NOT EXISTS games_o ON games (o_id, updated_at);
    `);
  }

  /**
   * A player's games with these rivals, those going on first, then the latest finished. Games
   * with anyone else, someone no longer a friend or gone from Orkult, are not listed.
   */
  of(userId: string, rivalIds: string[]): StoredGame[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM games
         WHERE (x_id = ?1 AND o_id IN (SELECT value FROM json_each(?2)))
            OR (o_id = ?1 AND x_id IN (SELECT value FROM json_each(?2)))
         ORDER BY status = 'playing' DESC, updated_at DESC LIMIT ?3`,
      )
      .all(userId, JSON.stringify(rivalIds), LISTED) as Row[];
    return rows.map(gameOf);
  }

  find(id: number): StoredGame | undefined {
    const row = this.db.prepare('SELECT * FROM games WHERE id = ?').get(id) as Row | undefined;
    return row && gameOf(row);
  }

  /**
   * A new game where the one who challenges plays X and starts; when the two already have one
   * going on, that one.
   */
  start(
    challengerId: string,
    opponentId: string,
  ): { game: StoredGame; created: boolean } | 'tooMany' {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const going = this.db
        .prepare(
          `SELECT * FROM games WHERE status = 'playing'
           AND ((x_id = ?1 AND o_id = ?2) OR (x_id = ?2 AND o_id = ?1))`,
        )
        .get(challengerId, opponentId) as Row | undefined;
      if (going) {
        this.db.exec('COMMIT');
        return { game: gameOf(going), created: false };
      }
      const { playing } = this.db
        .prepare(
          `SELECT count(*) AS playing FROM games WHERE status = 'playing' AND (x_id = ?1 OR o_id = ?1)`,
        )
        .get(challengerId) as { playing: number };
      if (playing >= MOST_PLAYING) {
        this.db.exec('COMMIT');
        return 'tooMany';
      }
      const { lastInsertRowid } = this.db
        .prepare(
          `INSERT INTO games (x_id, o_id, board, turn, status, updated_at)
           VALUES (?, ?, ?, 'x', 'playing', ?)`,
        )
        .run(challengerId, opponentId, EMPTY, Date.now());
      this.db.exec('COMMIT');
      return { game: this.find(Number(lastInsertRowid)) as StoredGame, created: true };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /**
   * One move. The board is written only if it is still the one the move was made on, so two
   * moves at once, from two windows, never both count.
   */
  move(id: number, userId: string, cell: number): MoveOutcome {
    const game = this.find(id);
    if (!game) return 'none';
    const mark: Mark | null = game.xId === userId ? 'x' : game.oId === userId ? 'o' : null;
    if (!mark) return 'notYours';
    if (game.status !== 'playing') return 'over';
    if (game.turn !== mark) return 'notYourTurn';
    const board = play(game.board, cell, mark);
    if (!board) return 'taken';
    const { changes } = this.db
      .prepare(
        `UPDATE games SET board = ?, turn = ?, status = ?, updated_at = ?
         WHERE id = ? AND board = ? AND status = 'playing'`,
      )
      .run(board, mark === 'x' ? 'o' : 'x', statusOf(board), Date.now(), id, game.board);
    return changes === 1 ? (this.find(id) as StoredGame) : 'notYourTurn';
  }

  /** Wins, losses and draws of everything finished, whoever the rival was. */
  scoreOf(userId: string): Score {
    const row = this.db
      .prepare(
        `SELECT
           sum((x_id = ?1 AND status = 'x') OR (o_id = ?1 AND status = 'o')) AS wins,
           sum((x_id = ?1 AND status = 'o') OR (o_id = ?1 AND status = 'x')) AS losses,
           sum(status = 'draw') AS draws
         FROM games WHERE (x_id = ?1 OR o_id = ?1) AND status <> 'playing'`,
      )
      .get(userId) as { wins: number | null; losses: number | null; draws: number | null };
    return { wins: row.wins ?? 0, losses: row.losses ?? 0, draws: row.draws ?? 0 };
  }

  close(): void {
    this.db.close();
  }
}

function gameOf(row: Row): StoredGame {
  return {
    id: row.id,
    xId: row.x_id,
    oId: row.o_id,
    board: row.board,
    turn: row.turn,
    status: row.status,
    updatedAt: row.updated_at,
  };
}
