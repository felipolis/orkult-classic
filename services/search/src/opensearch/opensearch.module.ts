import { Module, type OnApplicationShutdown } from '@nestjs/common';
import { Client } from '@opensearch-project/opensearch';
import { readIdentity } from '@orkult/identity';
import { DatabaseProbe, readSettings, storeUrl } from '@orkult/service-kit';

/** How the health check reaches OpenSearch. */
export abstract class OpenSearchProbe extends DatabaseProbe {}

/** The connection to OpenSearch, where Busca keeps its indexes. */
export abstract class OpenSearch {
  abstract readonly client: Client;
}

export function connectToOpenSearch(): Client {
  const { OPENSEARCH_URL } = readSettings({ OPENSEARCH_URL: storeUrl(/^https?$/) });
  // A search waits at most this long: a slow OpenSearch is a search that is down.
  // The certificate is how OpenSearch knows who asks; there is no password.
  const ssl = readIdentity();
  return new Client({ node: OPENSEARCH_URL, ssl, requestTimeout: 5_000, maxRetries: 1 });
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
