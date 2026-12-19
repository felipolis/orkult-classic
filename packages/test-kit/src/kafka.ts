import { randomUUID } from 'node:crypto';
import { Producer } from '@platformatic/kafka';
import { GenericContainer, Wait } from 'testcontainers';
import { freePort } from './free-port.js';

/** A Kafka with these topics, empty, and a way to announce on them as Debezium does. */
export async function startKafka(...topics: string[]) {
  // Kafka tells its clients where to find it, so the port is chosen before it starts.
  const port = await freePort();
  const container = await new GenericContainer('apache/kafka:4.2.2')
    .withExposedPorts({ container: port, host: port })
    .withEnvironment({
      KAFKA_NODE_ID: '1',
      KAFKA_PROCESS_ROLES: 'broker,controller',
      KAFKA_CONTROLLER_QUORUM_VOTERS: '1@localhost:9093',
      KAFKA_CONTROLLER_LISTENER_NAMES: 'CONTROLLER',
      KAFKA_LISTENERS: `TESTS://:${port},CONTROLLER://:9093`,
      KAFKA_ADVERTISED_LISTENERS: `TESTS://127.0.0.1:${port}`,
      KAFKA_LISTENER_SECURITY_PROTOCOL_MAP: 'TESTS:PLAINTEXT,CONTROLLER:PLAINTEXT',
      KAFKA_INTER_BROKER_LISTENER_NAME: 'TESTS',
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: '1',
      KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS: '0',
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: 'false',
    })
    .withWaitStrategy(Wait.forLogMessage(/Kafka Server started/))
    .start();

  const address = `127.0.0.1:${port}`;
  for (const topic of topics) {
    const { exitCode, output } = await container.exec([
      '/opt/kafka/bin/kafka-topics.sh',
      ...['--bootstrap-server', address, '--create', '--topic', topic, '--partitions', '3'],
    ]);
    if (exitCode !== 0) throw new Error(output);
  }
  const producer = new Producer<string, Buffer, string, string>({
    clientId: 'tests',
    bootstrapBrokers: [address],
    serializers: {
      key: (text) => Buffer.from(text ?? ''),
      value: (bytes) => bytes,
      headerKey: (text) => Buffer.from(text ?? ''),
      headerValue: (text) => Buffer.from(text ?? ''),
    },
  });
  return {
    address,
    /** Each event goes with the id header that the outbox gives it; null sends it without one. */
    async send(topic: string, payload: Uint8Array, id: string | null = randomUUID()) {
      const headers: Record<string, string> = id === null ? {} : { id };
      await producer.send({
        messages: [{ topic, key: randomUUID(), value: Buffer.from(payload), headers }],
      });
    },
    async stop() {
      await producer.close();
      await container.stop();
    },
  };
}
