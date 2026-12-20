import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { OpenSearch } from '../opensearch/opensearch.module.js';
import { Sources } from '../sources/sources.js';
import { KINDS } from './kinds.js';
import { missing, rebuild } from './rebuild.js';

/** How often a missing index is looked for. */
const EVERY_MS = 30_000;

/**
 * Builds the indexes that do not exist: on the first start, or after OpenSearch lost its data.
 * Building one again on purpose is "pnpm search:rebuild".
 */
@Injectable()
export class Builder implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(Builder.name);
  private building?: Repetition;

  constructor(
    private readonly openSearch: OpenSearch,
    private readonly sources: Sources,
  ) {}

  onApplicationBootstrap(): void {
    this.building = repeat(Builder.name, EVERY_MS, async (stopping) => {
      for (const kind of await missing(this.openSearch.client, KINDS)) {
        if (stopping.aborted) return;
        const log = (text: string) => this.logger.log(text);
        if ((await rebuild(this.openSearch.client, this.sources, kind, log)) === 'busy') {
          log(`Another Busca builds ${kind}`);
        }
      }
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.building?.stop();
    this.sources.close();
  }
}
