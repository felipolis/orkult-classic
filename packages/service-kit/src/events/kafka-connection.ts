import { readIdentity } from '@orkult/identity';
import { z } from 'zod';
import { readSettings } from '../settings.js';

/** Where Kafka is, and who asks: it knows each service by its certificate, as the services do. */
export function kafkaConnection() {
  const { KAFKA_BROKERS } = readSettings({ KAFKA_BROKERS: z.string().min(1) });
  const identity = readIdentity();
  return { bootstrapBrokers: KAFKA_BROKERS.split(','), ...(identity && { tls: identity }) };
}
