import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { runner } from 'node-pg-migrate';
import { Pool } from 'pg';

/** An empty database with the tables of the service being tested. */
export async function startPostgres() {
  const container = await new PostgreSqlContainer('postgres:18.7-alpine')
    .withCommand(['postgres', '-c', 'wal_level=logical'])
    .start();
  const url = container.getConnectionUri();
  await runner({
    databaseUrl: url,
    dir: 'migrations/postgres',
    migrationsTable: 'pgmigrations',
    direction: 'up',
    log: () => {},
  });

  const pool = new Pool({ connectionString: url });
  // A test may stop Postgres on purpose.
  pool.on('error', () => {});
  return {
    url,
    pool,
    async stop() {
      if (pool.ended) return;
      await pool.end();
      await container.stop();
    },
  };
}
