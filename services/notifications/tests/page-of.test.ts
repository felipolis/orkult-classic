import { describe, expect, test } from 'vitest';
import { pageOf, READ_AT_ONCE } from '../src/updates/page-of.js';
import { updateIdOf } from '../src/updates/update.js';
import type { StoredUpdate } from '../src/updates/update-store.js';

/** A box of this many updates, newest first, one a minute; the unreadable ones are not shown. */
function box(count: number, unreadable: (index: number) => boolean = () => false) {
  const updates: StoredUpdate[] = Array.from({ length: count }, (_, index) => ({
    updateId: updateIdOf(new Date(Date.UTC(2008, 11, 1) - index * 60_000), String(index)),
    actorId: String(index),
    content: `status:${index}`,
    what: { $case: 'status', value: { html: String(index) } },
  }));
  const reads: (string | undefined)[] = [];
  const readSome = async (before: string | undefined) => {
    reads.push(before);
    const from = before ? updates.findIndex(({ updateId }) => updateId === before) + 1 : 0;
    const rows = updates.slice(from, from + READ_AT_ONCE);
    return {
      updates: rows.filter(({ actorId }) => !unreadable(Number(actorId))),
      last: rows.at(-1)?.updateId,
      count: rows.length,
    };
  };
  return { updates, reads, readSome };
}

describe('a page of updates', () => {
  test('full, it goes on after its last update', async () => {
    const { updates, readSome } = box(40);
    const page = await pageOf(undefined, readSome, async (read) => read);
    expect(page.updates.map(({ id }) => id)).toEqual(updates.slice(0, 10).map((u) => u.updateId));
    expect(page.next).toBe(updates[9]?.updateId);
  });

  test('the last one has no next', async () => {
    const { updates, readSome } = box(12);
    const page = await pageOf(updates[1]?.updateId, readSome, async (read) => read);
    expect(page.updates).toHaveLength(10);
    expect(page.next).toBeUndefined();
  });

  test('rows this version cannot read are passed over, and the paging goes on', async () => {
    // The first 35 rows are of a kind this version does not know.
    const { updates, readSome } = box(50, (index) => index < 35);
    const page = await pageOf(undefined, readSome, async (read) => read);
    expect(page.updates.map(({ actorId }) => actorId)).toEqual(
      Array.from({ length: 10 }, (_, index) => String(35 + index)),
    );
    expect(page.next).toBe(updates[44]?.updateId);
  });

  test('when almost every row is left out, it stops reading and goes on after the last row read', async () => {
    const { updates, reads, readSome } = box(1_000);
    const keepFew = async (read: StoredUpdate[]) =>
      read.filter(({ actorId }) => Number(actorId) % 100 === 0);
    const page = await pageOf(undefined, readSome, keepFew);
    // Ten rounds of thirty: three hundred rows, three of them kept.
    expect(reads).toHaveLength(10);
    expect(page.updates.map(({ actorId }) => actorId)).toEqual(['0', '100', '200']);
    expect(page.next).toBe(updates[299]?.updateId);

    const after = await pageOf(page.next, readSome, keepFew);
    expect(after.updates.map(({ actorId }) => actorId)).toEqual(['300', '400', '500']);
  });
});
