import { Injectable, Logger } from '@nestjs/common';
import type { Client } from '@opensearch-project/opensearch';
import type { Kind } from '../indexes/kinds.js';
import { Targets } from '../indexes/targets.js';
import { OpenSearch } from '../opensearch/opensearch.module.js';
import type { Versioned } from './documents.js';

const logger = new Logger('Indexer');
/** Indexes built again one after another while a change is written: never in practice. */
const MOST_ROUNDS = 3;

/**
 * Writes what the owner services announce. Each copy carries the version its owner gave it,
 * and OpenSearch keeps it only if no newer one is there: events arriving twice or late change
 * nothing.
 */
@Injectable()
export class Indexer {
  constructor(
    private readonly openSearch: OpenSearch,
    private readonly targets: Targets,
  ) {}

  put(versioned: Versioned): Promise<void> {
    return this.onEach(versioned.kind, (index) =>
      writeAll(this.openSearch.client, index, [versioned]),
    );
  }

  /**
   * Does the work on every index of the kind. One found gone was replaced by an index built
   * again: the indexes are looked for anew, and the work done on those not done yet.
   */
  private async onEach(
    kind: Kind,
    work: (index: string) => Promise<'written' | 'index gone'>,
  ): Promise<void> {
    const done = new Set<string>();
    for (let round = 0; round < MOST_ROUNDS; round += 1) {
      const indexes = (await this.targets.of(kind)).filter((index) => !done.has(index));
      if (!indexes.length && done.size) return;
      if (!indexes.length) throw new Error(`No index of ${kind} yet`);
      let anyGone = false;
      for (const index of indexes) {
        if ((await work(index)) === 'written') {
          done.add(index);
        } else {
          this.targets.forget(index);
          anyGone = true;
        }
      }
      if (!anyGone) return;
      await this.targets.lookAgain();
    }
    throw new Error(`The indexes of ${kind} keep going away`);
  }
}

type BulkItem = { index?: { _id: string; status: number; error?: { type: string } } };

/**
 * Writes in one request; a newer copy already there is no failure. A document OpenSearch
 * refuses as it is (status 400) would be refused every time: it is logged and left out, or it
 * would hold up every event after it. Anything else fails, to be tried again.
 */
export async function writeAll(
  client: Client,
  index: string,
  all: Versioned[],
): Promise<'written' | 'index gone'> {
  if (!all.length) return 'written';
  const { body } = await client.bulk({
    body: all.flatMap(({ id, version, document }) => [
      { index: { _index: index, _id: id, version, version_type: 'external_gte' } },
      document,
    ]),
  });
  const failed = (body.items as BulkItem[])
    .map(({ index: item }) => item)
    .filter((item) => item?.error && item.status !== 409);
  if (failed.some((item) => item?.error?.type === 'index_not_found_exception')) {
    return 'index gone';
  }
  for (const item of failed.filter((each) => each?.status === 400)) {
    logger.error(`Left out ${index}/${item?._id}, refused as it is: ${item?.error?.type}`);
  }
  const retry = failed.find((item) => item?.status !== 400);
  if (retry) throw new Error(`Not indexed: ${retry.status} ${retry.error?.type}`);
  return 'written';
}

export function isIndexGone(error: unknown): boolean {
  const { body } = (error as { meta?: { body?: { error?: { type?: string } } } }).meta ?? {};
  return body?.error?.type === 'index_not_found_exception';
}
