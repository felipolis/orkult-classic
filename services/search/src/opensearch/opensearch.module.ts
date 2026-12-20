import { Module, type OnApplicationShutdown } from '@nestjs/common';
import { Client } from '@opensearch-project/opensearch';
import { DatabaseProbe, readSettings } from '@orkult/service-kit';
import { z } from 'zod';

/** How the health check reaches OpenSearch. */
export abstract class OpenSearchProbe extends DatabaseProbe {}

/** The connection to OpenSearch, where Busca keeps its indexes. */
export abstract class OpenSearch {
  abstract readonly client: Client;
}

export function connectToOpenSearch(): Client {
  const { OPENSEARCH_URL } = readSettings({ OPENSEARCH_URL: z.url({ protocol: /^https?$/ }) });
  // A search waits at most this long: a slow OpenSearch is a search that is down.
  return new Client({ node: OPENSEARCH_URL, requestTimeout: 5_000, maxRetries: 1 });
}

@Module({
  providers: [
    { provide: OpenSearch, useFactory: () => ({ client: connectToOpenSearch() }) },
    {
      provide: OpenSearchProbe,
      useFactory: ({ client }: OpenSearch): DatabaseProbe => ({
        name: 'OpenSearch',
        ping: async () => {
          await client.cluster.health({ wait_for_status: 'yellow', timeout: '2s' });
        },
      }),
      inject: [OpenSearch],
    },
  ],
  exports: [OpenSearch, OpenSearchProbe],
})
export class OpenSearchModule implements OnApplicationShutdown {
  static readonly probe = OpenSearchProbe;

  constructor(private readonly openSearch: OpenSearch) {}

  async onApplicationShutdown(): Promise<void> {
    await this.openSearch.client.close();
  }
}
