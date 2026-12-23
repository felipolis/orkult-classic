import { setTimeout as wait } from 'node:timers/promises';
import { Logger } from '@nestjs/common';
import {
  Consumer,
  type Message,
  type MessagesStream,
  MessagesStreamFallbackModes,
  MessagesStreamModes,
} from '@platformatic/kafka';
import { z } from 'zod';
import { type Repetition, repeat } from '../background/repeat.js';
import { readSettings } from '../settings.js';

/** A service that fell without saying goodbye holds its events this long, then others get them. */
const PRESUMED_DEAD_MS = 10_000;
const RECONNECT_MS = 2_000;
const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
const FIRST_RETRY_MS = 500;
const LONGEST_RETRY_MS = 30_000;

type EventConsumer = Consumer<Buffer, Buffer, string, string>;
type EventStream = MessagesStream<Buffer, Buffer, string, string>;
type EventMessage = Message<Buffer, Buffer, string, string>;

export type EventReader<Event> = {
  topic: string;
  decode(payload: Uint8Array): Event;
  /**
   * May run twice for the same event, always with the same id and time: when the event was
   * written to its topic.
   */
  handle(event: Event, id: string, at: Date): Promise<void>;
};

/**
 * Reads topics from where this group stopped last time: a whole service, or a part of it that
 * must not wait for the rest. An event only counts as read after it is handled; while that
 * fails, it is tried again and all the others of the group wait. One that can never be handled
 * is logged and skipped, or it would stop the reading for good.
 */
export function readEvents(group: string, readers: EventReader<unknown>[]): Repetition {
  const { KAFKA_BROKERS } = readSettings({ KAFKA_BROKERS: z.string().min(1) });
  const logger = new Logger('Events');
  const stopping = new AbortController();
  const readerOf = new Map(readers.map((reader) => [reader.topic, reader]));

  async function read(): Promise<void> {
    const consumer = new Consumer({
      clientId: group,
      groupId: group,
      bootstrapBrokers: KAFKA_BROKERS.split(','),
      sessionTimeout: PRESUMED_DEAD_MS,
      rebalanceTimeout: PRESUMED_DEAD_MS,
      deserializers: { headerKey: String, headerValue: String },
    });
    // Lost connections also reach the stream below, which starts the reading again.
    consumer.on('error', (error: Error) => logger.warn(`Kafka: ${error.message}`));
    const close = () => void consumer.close(true).catch(() => {});
    stopping.signal.addEventListener('abort', close, { once: true });
    try {
      const messages = await consume(consumer);
      for await (const message of messages) {
        await handle(message);
        if (stopping.signal.aborted) return;
        await message.commit();
      }
    } finally {
      stopping.signal.removeEventListener('abort', close);
      await consumer.close(true).catch(() => {});
    }
  }

  /**
   * When the reading stops right as the stream opens, the stream fails before the loop above
   * listens to it, and an error nobody listens to ends the process. The loop still gets it.
   */
  function consume(consumer: EventConsumer): Promise<EventStream> {
    const { promise, resolve, reject } = Promise.withResolvers<EventStream>();
    consumer.consume(
      {
        topics: [...readerOf.keys()],
        mode: MessagesStreamModes.COMMITTED,
        fallbackMode: MessagesStreamFallbackModes.EARLIEST,
        autocommit: false,
      },
      (error, messages) => {
        if (!messages) return reject(error);
        messages.on('error', () => {});
        resolve(messages);
      },
    );
    return promise;
  }

  async function handle(message: EventMessage): Promise<void> {
    const reader = readerOf.get(message.topic);
    const id = message.headers.get('id');
    const place = `${message.topic}/${message.partition}/${message.offset}`;
    if (!reader || !id || !UUID.test(id)) {
      logger.error(`Skipped an event without a valid id at ${place}`);
      return;
    }
    let event: unknown;
    try {
      event = reader.decode(message.value);
    } catch (error) {
      logger.error(`Skipped an unreadable event at ${place}: ${error}`);
      return;
    }
    let delay = FIRST_RETRY_MS;
    while (!stopping.signal.aborted) {
      try {
        return await reader.handle(event, id, new Date(Number(message.timestamp)));
      } catch (error) {
        if (isRefusedByPostgres(error)) {
          logger.error(`Skipped an event that does not fit the database at ${place}: ${error}`);
          return;
        }
        logger.error(`Event at ${place} failed, trying again in ${delay} ms: ${error}`);
        await wait(delay, undefined, { signal: stopping.signal }).catch(() => {});
        delay = Math.min(delay * 2, LONGEST_RETRY_MS);
      }
    }
  }

  // When the connection is lost for good, the reading starts again from the last event read.
  const reading = repeat('Events', RECONNECT_MS, read);
  return {
    async stop() {
      stopping.abort();
      await reading.stop();
    },
  };
}

/** Classes 22 and 23 are about the data itself: the same event would be refused every time. */
function isRefusedByPostgres(error: unknown): boolean {
  const { code } = error as { code?: unknown };
  return typeof code === 'string' && /^2[23]\w{3}$/.test(code);
}
