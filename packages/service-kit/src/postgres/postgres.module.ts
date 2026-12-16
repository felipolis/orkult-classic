import { Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'pg';
import { z } from 'zod';
import { readSettings } from '../settings.js';

/** The service's own database. */
@Module({
  providers: [{ provide: Pool, useFactory: createPool }],
  exports: [Pool],
})
export class PostgresModule implements OnApplicationShutdown {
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
