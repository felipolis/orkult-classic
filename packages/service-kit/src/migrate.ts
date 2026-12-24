import { trustOurAuthority } from '@orkult/identity';
import { runner } from 'node-pg-migrate';
import { migrateCassandra } from './cassandra/migrate.js';
import { readSettings, storeUrl } from './settings.js';

/** Where the steps of each database are, from the service's own folder. */
export type MigrationFolders = { postgres?: string; cassandra?: string };

/**
 * Takes the service's databases to the tables this version expects, wherever the settings say
 * they are. Safe to run again: only the steps that have not run yet do.
 */
export async function migrate({ postgres, cassandra }: MigrationFolders): Promise<void> {
  trustOurAuthority();
  if (postgres) {
    const { DATABASE_URL } = readSettings({ DATABASE_URL: storeUrl(/^postgres(ql)?$/) });
    await runner({
      databaseUrl: DATABASE_URL,
      dir: postgres,
      migrationsTable: 'pgmigrations',
      direction: 'up',
      verbose: false,
    });
  }
  if (cassandra) await migrateCassandra(cassandra);
}
