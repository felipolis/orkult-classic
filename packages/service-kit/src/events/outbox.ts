import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';

export type OutgoingEvent = {
  topic: string;
  /** Events with the same key are read in the order they were written. */
  key: string;
  payload: Uint8Array;
};

/**
 * Announces something in the same transaction that makes it true: Debezium reads the insert
 * in Postgres's write-ahead log and takes it to Kafka. The row itself is no longer needed, so
 * it goes away right here and the table stays empty.
 */
export async function announce(transaction: PoolClient, event: OutgoingEvent): Promise<void> {
  const id = randomUUID();
  await transaction.query('INSERT INTO outbox (id, topic, key, payload) VALUES ($1, $2, $3, $4)', [
    id,
    event.topic,
    event.key,
    event.payload,
  ]);
  await transaction.query('DELETE FROM outbox WHERE id = $1', [id]);
}
