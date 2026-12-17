import { type AccountsServer, AccountsService } from '@orkult/contracts/accounts';
import { AccountEmailRequested, AccountEvent } from '@orkult/contracts/accounts-events';
import { connectTo } from '@orkult/contracts/calls';
import { type HealthServer, HealthService } from '@orkult/contracts/health';
import { runService } from '@orkult/service-kit';
import { freePort, startContainer, startPostgres } from '@orkult/test-kit';
import { AccountsModule } from '../../src/accounts.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;

/** The real service, with a Postgres and a Redis of its own. */
export async function startContas() {
  const [postgres, redis] = await Promise.all([
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
  ]);
  const database = postgres.pool;
  process.env.DATABASE_URL = postgres.url;
  process.env.REDIS_URL = `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`;
  process.env.GRPC_ADDRESS = `127.0.0.1:${await freePort()}`;

  await database.query("SELECT pg_create_logical_replication_slot('tests', 'test_decoding')");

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

    /** What was announced since the last time, read where Debezium reads: the write-ahead log. */
    async announced() {
      const { rows } = await database.query<{ data: string }>(
        "SELECT data FROM pg_logical_slot_get_changes('tests', NULL, NULL) WHERE data LIKE 'table public.outbox: INSERT%'",
      );
      const events = rows.map(({ data }) => ({
        topic: data.match(/topic\[text\]:'([^']*)'/)?.[1],
        payload: Buffer.from(data.match(/payload\[bytea\]:'\\x([^']*)'/)?.[1] ?? '', 'hex'),
      }));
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
      await Promise.all([postgres.stop(), redis.stop()]);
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
