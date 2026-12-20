import type { Pool } from 'pg';

const SLOT = 'tests';

/**
 * Reads what a service announced where Debezium reads it: the write-ahead log. Call before the
 * service writes anything; each read returns what was announced since the one before. Reads
 * take turns: Postgres lets one reader at a time use the slot.
 */
export async function watchOutbox(database: Pool) {
  await database.query("SELECT pg_create_logical_replication_slot($1, 'test_decoding')", [SLOT]);
  let turn: Promise<unknown> = Promise.resolve();
  const read = async () => {
    const { rows } = await database.query<{ data: string }>(
      `SELECT data FROM pg_logical_slot_get_changes($1, NULL, NULL)
       WHERE data LIKE 'table public.outbox: INSERT%'`,
      [SLOT],
    );
    return rows.map(({ data }) => ({
      topic: data.match(/topic\[text\]:'([^']*)'/)?.[1] ?? '',
      key: data.match(/key\[text\]:'([^']*)'/)?.[1] ?? '',
      payload: Buffer.from(data.match(/payload\[bytea\]:'\\x([^']*)'/)?.[1] ?? '', 'hex'),
    }));
  };
  return function announced(): Promise<{ topic: string; key: string; payload: Buffer }[]> {
    const next = turn.then(read, read);
    turn = next;
    return next;
  };
}
