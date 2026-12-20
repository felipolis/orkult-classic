import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { OpenSearch } from '../opensearch/opensearch.module.js';
import { isIndexOf, KINDS, type Kind } from './kinds.js';

/** How often each Busca looks for indexes being built. The building waits twice as long. */
export const TARGETS_EVERY_MS = 5_000;

/**
 * Where a change goes: every index of its kind, the one the alias reaches and any being built
 * beside it, so a change made while an index is built again is in the new one too.
 */
@Injectable()
export class Targets implements OnApplicationBootstrap, OnApplicationShutdown {
  private known = new Map<Kind, string[]>();
  private looking?: Repetition;

  constructor(private readonly openSearch: OpenSearch) {}

  onApplicationBootstrap(): void {
    this.looking = repeat('Targets', TARGETS_EVERY_MS, () => this.lookAgain());
  }

  /** The indexes of the kind; asked again when none is known yet. */
  async of(kind: Kind): Promise<string[]> {
    if (!this.known.get(kind)?.length) await this.lookAgain();
    return this.known.get(kind) ?? [];
  }

  /** An index found gone while written to: no more writes until it appears again. */
  forget(index: string): void {
    for (const [kind, indexes] of this.known) {
      this.known.set(
        kind,
        indexes.filter((each) => each !== index),
      );
    }
  }

  async lookAgain(): Promise<void> {
    const { body } = await this.openSearch.client.cat.indices({
      index: KINDS.map((kind) => `${kind}-*`).join(','),
      format: 'json',
      h: ['index'],
    });
    const names = (body as { index: string }[]).map(({ index }) => index);
    this.known = new Map(
      KINDS.map((kind) => [kind, names.filter((name) => isIndexOf(kind, name))]),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.looking?.stop();
  }
}
