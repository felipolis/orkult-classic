import { isIP } from 'node:net';
import { Module, type OnApplicationShutdown } from '@nestjs/common';
import { readIdentity } from '@orkult/identity';
import { auth, Client, types } from 'cassandra-driver';
import { z } from 'zod';
import { DatabaseProbe } from '../health/database-probe.js';
import { readSettings } from '../settings.js';

/** How the health check reaches the Cassandra keyspace. */
export abstract class CassandraProbe extends DatabaseProbe {}

/** The service's own keyspace. */
export abstract class Cassandra {
  abstract readonly client: Client;
}

@Module({
  providers: [
    { provide: Cassandra, useFactory: () => ({ client: connectToCassandra() }) },
    {
      provide: CassandraProbe,
      useFactory: ({ client }: Cassandra): DatabaseProbe => ({
        name: 'Cassandra',
        ping: async () => {
          await client.execute('SELECT release_version FROM system.local');
        },
      }),
      inject: [Cassandra],
    },
  ],
  exports: [Cassandra, CassandraProbe],
})
export class CassandraModule implements OnApplicationShutdown {
  static readonly probe = CassandraProbe;

  constructor(private readonly cassandra: Cassandra) {}

  async onApplicationShutdown(): Promise<void> {
    await this.cassandra.client.shutdown();
  }
}

/** Reads and writes go to a majority of the copies, so a write is always seen by the next read. */
export function connectToCassandra(keyspace?: string): Client {
  const settings = readSettings({
    CASSANDRA_CONTACT_POINTS: z.string().min(1),
    CASSANDRA_DATACENTER: z.string().min(1),
    CASSANDRA_KEYSPACE: z.string().regex(/^[a-z_]+$/),
    CASSANDRA_USER: z.string().optional(),
    CASSANDRA_PASSWORD: z.string().optional(),
  });
  const { CASSANDRA_USER: user, CASSANDRA_PASSWORD: password } = settings;
  const contactPoints = settings.CASSANDRA_CONTACT_POINTS.split(',');
  const identity = readIdentity();
  return new Client({
    contactPoints,
    localDataCenter: settings.CASSANDRA_DATACENTER,
    keyspace: keyspace ?? settings.CASSANDRA_KEYSPACE,
    authProvider: user && password ? new auth.PlainTextAuthProvider(user, password) : undefined,
    ...(identity && {
      sslOptions: { ...identity, rejectUnauthorized: true, servername: nameOf(contactPoints[0]) },
    }),
    queryOptions: {
      consistency: types.consistencies.localQuorum,
      serialConsistency: types.consistencies.localSerial,
      prepare: true,
    },
    socketOptions: { connectTimeout: 2_000, readTimeout: 5_000 },
  });
}

/**
 * The driver goes to each node by its number, but all their certificates carry this name. Where
 * the settings give a number instead, as on this computer, that is what the certificate has.
 */
function nameOf(contactPoint = ''): string | undefined {
  const host = contactPoint.replace(/:\d+$/, '');
  return isIP(host) ? undefined : host;
}
