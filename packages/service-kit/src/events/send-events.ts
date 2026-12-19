import { setTimeout as wait } from 'node:timers/promises';
import { Logger } from '@nestjs/common';
import { ProduceAcks, Producer } from '@platformatic/kafka';
import { z } from 'zod';
import { readSettings } from '../settings.js';

/** Past this, the caller is told the event is not safe yet, and tries again later. */
const SAFE_WITHIN_MS = 1_000;

export type DirectEvent = {
  topic: string;
  /** Events with the same key are read in the order they were written. */
  key: string;
  /** The same fact always goes with the same id, so its readers can tell a second copy. */
  id: string;
  payload: Uint8Array;
};

/** Kafka could not keep the event within the time: nothing may be counted as done. */
export class EventNotSafe extends Error {}

/**
 * Writes events straight to Kafka, for services whose database cannot hold an outbox. An
 * event counts as safe only once every copy of the topic has it. A send that took too long
 * may still arrive later: that is why the same fact always goes with the same id.
 */
export function sendEvents(service: string) {
  const { KAFKA_BROKERS } = readSettings({ KAFKA_BROKERS: z.string().min(1) });
  const logger = new Logger('Events');
  const producer = new Producer<string, Buffer, string, string>({
    clientId: service,
    bootstrapBrokers: KAFKA_BROKERS.split(','),
    acks: ProduceAcks.ALL,
    idempotent: true,
    timeout: SAFE_WITHIN_MS,
    retries: 0,
    serializers: {
      key: (text) => Buffer.from(text ?? ''),
      value: (bytes) => bytes,
      headerKey: (text) => Buffer.from(text ?? ''),
      headerValue: (text) => Buffer.from(text ?? ''),
    },
  });
  producer.on('error', (error: Error) => logger.warn(`Kafka: ${error.message}`));

  return {
    /**
     * Connects, gets the producer's id and learns where the topics live, so the first event
     * does not spend its second on that. Without Kafka the service still starts: its sends
     * fail until Kafka is back.
     */
    async warmUp(topics: string[]): Promise<void> {
      try {
        await producer.initIdempotentProducer({});
        await producer.metadata({ topics });
      } catch (error) {
        logger.warn(`Kafka not reached yet: ${error instanceof Error ? error.message : error}`);
      }
    },
    async send(event: DirectEvent): Promise<void> {
      const stopWaiting = new AbortController();
      const sending = producer.send({
        messages: [
          {
            topic: event.topic,
            key: event.key,
            value: Buffer.from(event.payload),
            headers: { id: event.id },
          },
        ],
      });
      // Read later too, or a late failure would go unhandled.
      sending.catch((error: Error) => logger.warn(`Event ${event.id} not sent: ${error.message}`));
      const tooLate = wait(SAFE_WITHIN_MS, 'late' as const, { signal: stopWaiting.signal });
      try {
        const first = await Promise.race([sending, tooLate]).catch(() => 'failed' as const);
        if (first === 'late' || first === 'failed') throw new EventNotSafe(event.id);
      } finally {
        stopWaiting.abort();
        tooLate.catch(() => {});
      }
    },
    async close(): Promise<void> {
      await producer.close(true).catch(() => {});
    },
  };
}
