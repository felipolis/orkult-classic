import type { Update } from '@orkult/contracts/notifications';
import { UPDATES_PER_PAGE, updateAt } from './update.js';
import type { Slice, StoredUpdate } from './update-store.js';

/** Copies read from the box at a time, while the page is not full. */
export const READ_AT_ONCE = 30;
/** A page never reads more than this many copies, however many are left out. */
const MOST_ROUNDS = 10;

/**
 * A page of updates, newest first, after the one given: rows are read a few at a time until the
 * page is full past those left out, or the rows end, or enough were read.
 */
export async function pageOf(
  after: string | undefined,
  readSome: (before: string | undefined) => Promise<Slice>,
  keep: (read: StoredUpdate[]) => Promise<StoredUpdate[]>,
): Promise<{ updates: Update[]; next?: string }> {
  const kept: StoredUpdate[] = [];
  let before = after;
  let ended = false;
  for (let round = 0; round < MOST_ROUNDS && kept.length <= UPDATES_PER_PAGE; round++) {
    const { updates, last, count } = await readSome(before);
    if (updates.length > 0) kept.push(...(await keep(updates)));
    before = last ?? before;
    ended = count < READ_AT_ONCE;
    if (ended) break;
  }
  const page = kept.slice(0, UPDATES_PER_PAGE);
  // A full page goes on after its last; a page cut short by the rounds, after the last row read.
  const next = kept.length > UPDATES_PER_PAGE ? page.at(-1)?.updateId : ended ? undefined : before;
  return { updates: page.map(present), ...(next ? { next } : {}) };
}

function present({ updateId, actorId, what }: StoredUpdate): Update {
  return { id: updateId, actorId, at: updateAt(updateId), what };
}
