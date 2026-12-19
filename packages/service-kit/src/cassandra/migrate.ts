import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { readSettings } from '../settings.js';
import { connectToCassandra } from './cassandra.module.js';

/**
 * Creates the keyspace and runs, in name order, the .cql files of the folder that have not
 * run yet. Every statement in them is written so that running it again changes nothing, so a
 * run that fell halfway, or two runs at once, leave the same tables.
 */
export async function migrateCassandra(folder: string): Promise<void> {
  const {
    CASSANDRA_KEYSPACE: keyspace,
    CASSANDRA_DATACENTER: datacenter,
    CASSANDRA_COPIES,
  } = readSettings({
    CASSANDRA_KEYSPACE: z.string().regex(/^[a-z_]+$/),
    CASSANDRA_DATACENTER: z.string().regex(/^[\w-]+$/),
    CASSANDRA_COPIES: z.coerce.number().int().min(1).max(5),
  });

  const system = connectToCassandra('system');
  try {
    await system.execute(
      `CREATE KEYSPACE IF NOT EXISTS ${keyspace}
       WITH replication = {'class': 'NetworkTopologyStrategy', '${datacenter}': ${CASSANDRA_COPIES}}`,
    );
  } finally {
    await system.shutdown();
  }

  const client = connectToCassandra();
  try {
    await client.execute(
      'CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, done boolean)',
    );
    const files = (await readdir(folder)).filter((name) => name.endsWith('.cql')).sort();
    for (const name of files) {
      const { rows } = await client.execute('SELECT done FROM migrations WHERE name = ?', [name]);
      if (rows[0]?.get('done')) continue;
      for (const statement of statementsOf(await readFile(join(folder, name), 'utf8'))) {
        await client.execute(statement, [], { prepare: false });
      }
      await client.execute('INSERT INTO migrations (name, done) VALUES (?, true)', [name]);
    }
  } finally {
    await client.shutdown();
  }
}

/** The statements of a file: separated by ";", with the "--" comments left out. */
function statementsOf(text: string): string[] {
  return text
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n')
    .split(';')
    .map((statement) => statement.trim())
    .filter(Boolean);
}
