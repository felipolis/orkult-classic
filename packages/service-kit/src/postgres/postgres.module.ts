import { Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'pg';
import { z } from 'zod';
import { DatabaseProbe } from '../health/database-probe.js';
import { readSettings } from '../settings.js';

/** How the health check reaches the Postgres database. */
export abstract class PostgresProbe extends DatabaseProbe {}

/** The service's own Postgres database. */
@Module({
  providers: [
    { provide: Pool, useFactory: createPool },
    {
      provide: PostgresProbe,
      useFactory: (pool: Pool): DatabaseProbe => ({
        name: 'Postgres',
        ping: async () => {
          await pool.query('SELECT 1');
        },
      }),
      inject: [Pool],
    },
  ],
  exports: [Pool, PostgresProbe],
})
export class PostgresModule implements OnApplicationShutdown {
  static readonly probe = PostgresProbe;

  constructor(private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

function createPool(): Pool {
  const { DATABASE_URL } = readSettings({ DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }) });
  const pool = new Pool({
    connectionString: DATABASE_URL,
    connectionTimeoutMillis: 2_000,
    query_timeout: 5_000,
  });
  // An idle connection that drops is replaced on the next query; without a
  // listener here, the error would take the whole service down.
  const logger = new Logger(PostgresModule.name);
  pool.on('error', (error) => logger.warn(`Idle connection lost: ${error.message}`));
  return pool;
}
