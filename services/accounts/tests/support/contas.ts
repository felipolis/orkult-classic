import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import {
  AccountEmailRequested,
  AccountEvent,
  PersonErased,
} from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import { ERASURES_TOPIC, type ErasingService } from '@orkult/contracts/erasures';
import { type HealthServer, HealthService } from '@orkult/contracts/health';
import { runService } from '@orkult/service-kit';
import { freePort, startContainer, startKafka, startPostgres, watchOutbox } from '@orkult/test-kit';
import { AccountsModule } from '../../src/accounts.module.js';
import { Departures } from '../../src/lifecycle/departures.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;

/** The real service, with a Postgres, a Redis and a Kafka of its own. */
export async function startContas() {
  const [postgres, redis, kafka] = await Promise.all([
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
    startKafka(ERASURES_TOPIC),
  ]);
  const database = postgres.pool;
  process.env.DATABASE_URL = postgres.url;
  process.env.REDIS_URL = `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`;
  process.env.KAFKA_BROKERS = kafka.address;
  process.env.GRPC_ADDRESS = `127.0.0.1:${await freePort()}`;

  const outbox = await watchOutbox(database);

  const service = await runService(AccountsModule, [AccountsService]);
  const address = process.env.GRPC_ADDRESS;
  const accounts = connectTo<AccountsServer>(AccountsService, address, DEADLINE_MS);
  const health = connectTo<HealthServer>(HealthService, address, DEADLINE_MS);

  return {
    postgres,
    redis,
    database,
    ...accounts.calls,
    checkHealth: health.calls.check,

    /** Another service says it has erased someone, as it would on Kafka. */
    answerErased(userId: string, service: ErasingService) {
      return kafka.send(
        ERASURES_TOPIC,
        PersonErased.encode({ userId, service }).finish(),
        undefined,
        userId,
      );
    },
    /** What the hourly check does: tells who is due, warns of the late ones. */
    checkDepartures: () => service.get(Departures).check(),

    /** What was announced since the last time, read where Debezium reads: the write-ahead log. */
    async announced() {
      const events = await outbox();
      return {
        emails: events
          .filter(({ topic }) => topic === 'accounts.emails')
          .map(({ payload }) => AccountEmailRequested.decode(payload)),
        facts: events
          .filter(({ topic }) => topic === 'accounts')
          .map(({ payload }) => AccountEvent.decode(payload).event),
      };
    },

    async stop() {
      accounts.close();
      health.close();
      await service.close();
      await Promise.all([postgres.stop(), redis.stop(), kafka.stop()]);
    },
  };
}

export type Contas = Awaited<ReturnType<typeof startContas>>;

/** The secret inside the link of an e-mail. */
export function tokenIn(email: AccountEmailRequested | undefined): string {
  if (email?.email?.$case === 'confirmSignUp' || email?.email?.$case === 'resetPassword') {
    return email.email.value.token;
  }
  throw new Error('This e-mail has no link');
}
