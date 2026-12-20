import { setTimeout as wait } from 'node:timers/promises';
import type { Client, Types } from '@opensearch-project/opensearch';
import { goneOf } from '../indexing/documents.js';
import { isIndexGone, writeAll } from '../indexing/indexer.js';
import type { Sources } from '../sources/sources.js';
import { definitionOf, isIndexOf, type Kind } from './kinds.js';
import { TARGETS_EVERY_MS } from './targets.js';

/**
 * Builds the index of a kind again, from the rows of its owner service, while the old one keeps
 * answering:
 * 1. a new index is made; every Busca sees it within TARGETS_EVERY_MS and writes the changes
 *    of the events there too;
 * 2. what the old one knows was deleted is copied in first: an owner may still have the row of
 *    someone who just left, not erased yet;
 * 3. every row is copied in, with its version, so a change written meanwhile is never undone;
 * 4. the alias moves to the new index in one step, and the old ones go.
 *
 * One build of a kind at a time, whoever starts it: another under way, and this one is 'busy'.
 */
export async function rebuild(
  client: Client,
  sources: Sources,
  kind: Kind,
  log: (message: string) => void,
  waitMs = 2 * TARGETS_EVERY_MS,
): Promise<'built' | 'busy'> {
  const lock = `rebuilding-${kind}`;
  if (!(await takeLock(client, lock))) return 'busy';
  try {
    await build(client, sources, kind, log, waitMs);
    return 'built';
  } finally {
    await client.indices.delete({ index: lock }).catch((error: unknown) => {
      if (!isIndexGone(error)) throw error;
    });
  }
}

/** A lock older than this was left by a build that died, and is taken over [inferred]. */
const LOCK_STALE_MS = 60 * 60_000;

/** The lock is an index of its own: making one is atomic, and only one maker succeeds. */
async function takeLock(client: Client, lock: string): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await client.indices.create({
        index: lock,
        body: { settings: { number_of_shards: 1, number_of_replicas: 0 } },
      });
      return true;
    } catch (error) {
      if (!isTaken(error)) throw error;
    }
    const { body } = await client.indices.getSettings(
      { index: lock, name: 'index.creation_date' },
      { ignore: [404] },
    );
    const settings = (
      body as Record<string, { settings?: { index?: { creation_date?: string } } }>
    )[lock];
    const since = Number(settings?.settings?.index?.creation_date);
    if (Date.now() - since < LOCK_STALE_MS) return false;
    await client.indices.delete({ index: lock }).catch((error: unknown) => {
      if (!isIndexGone(error)) throw error;
    });
  }
  return false;
}

function isTaken(error: unknown): boolean {
  const { body } = (error as { meta?: { body?: { error?: { type?: string } } } }).meta ?? {};
  return body?.error?.type === 'resource_already_exists_exception';
}

async function build(
  client: Client,
  sources: Sources,
  kind: Kind,
  log: (message: string) => void,
  waitMs: number,
): Promise<void> {
  const index = `${kind}-${Date.now()}`;
  await client.indices.create({ index, body: definitionOf(kind) });
  log(`Building ${index}`);
  await wait(waitMs);

  await copyGone(client, kind, index);
  let count = 0;
  for await (const page of sources.pages(kind)) {
    if ((await writeAll(client, index, page)) === 'index gone') {
      throw new Error(`${index} went away while it was built`);
    }
    count += page.length;
  }
  await client.indices.refresh({ index });

  const { body } = await client.cat.indices({ index: `${kind}-*`, format: 'json', h: ['index'] });
  const older = (body as { index: string }[])
    .map(({ index: name }) => name)
    .filter((name) => isIndexOf(kind, name) && name !== index);
  await client.indices.updateAliases({
    body: {
      actions: [
        ...older.map((name) => ({ remove: { index: name, alias: kind } })),
        { add: { index, alias: kind } },
      ],
    },
  });
  for (const name of older) {
    await client.indices.delete({ index: name }).catch((error: unknown) => {
      if (!isIndexGone(error)) throw error;
    });
  }
  log(`${kind} now answers from ${index}, with ${count} documents`);
}

const GONE_PAGE = 1_000;

/** Copies the tombstones of the index the alias points to, if any, into the new one. */
async function copyGone(client: Client, kind: Kind, index: string): Promise<void> {
  const { body: exists } = await client.indices.existsAlias({ name: kind });
  if (!exists) return;
  let after: Types.Common.SortResults | undefined;
  for (;;) {
    const { body } = await client.search({
      index: kind,
      body: {
        size: GONE_PAGE,
        _source: false,
        query: { term: { gone: { value: true } } },
        sort: [{ _id: 'asc' }],
        ...(after && { search_after: after }),
      },
    });
    const hits = body.hits.hits;
    if (
      (await writeAll(
        client,
        index,
        hits.flatMap(({ _id }) => (_id ? [goneOf(kind, _id)] : [])),
      )) === 'index gone'
    ) {
      throw new Error(`${index} went away while it was built`);
    }
    if (hits.length < GONE_PAGE) return;
    after = hits.at(-1)?.sort;
  }
}

/** The kinds whose alias does not exist yet: never built, or lost. */
export async function missing(client: Client, kinds: readonly Kind[]): Promise<Kind[]> {
  const found: Kind[] = [];
  for (const kind of kinds) {
    const { body } = await client.indices.existsAlias({ name: kind });
    if (!body) found.push(kind);
  }
  return found;
}
