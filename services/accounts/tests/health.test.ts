import { once } from 'node:events';
import { createServer } from 'node:net';
import { promisify } from 'node:util';
import { credentials } from '@grpc/grpc-js';
import type { INestMicroservice } from '@nestjs/common';
import {
  type HealthCheckRequest,
  type HealthCheckResponse,
  HealthClient,
  HealthCheckResponse_ServingStatus as Status,
} from '@orkult/contracts/health';
import { runService } from '@orkult/service-kit';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { AccountsModule } from '../src/accounts.module.js';

let postgres: StartedPostgreSqlContainer;
let service: INestMicroservice;
let client: HealthClient;
let check: (request: HealthCheckRequest) => Promise<HealthCheckResponse>;

beforeAll(async () => {
  postgres = await new PostgreSqlContainer('postgres:18.7-alpine').start();
  process.env.DATABASE_URL = postgres.getConnectionUri();
  process.env.GRPC_ADDRESS = `127.0.0.1:${await freePort()}`;
  service = await runService(AccountsModule);
  client = new HealthClient(process.env.GRPC_ADDRESS, credentials.createInsecure());
  check = promisify(client.check.bind(client)) as typeof check;
}, 120_000);

afterAll(async () => {
  client.close();
  await service.close();
  await postgres.stop();
});

test('is healthy while its database answers', async () => {
  const answers = await Promise.all(Array.from({ length: 50 }, () => check({ service: '' })));

  expect(answers).toEqual(Array(50).fill({ status: Status.SERVING }));
});

test('keeps running and says so when the database goes away', async () => {
  await postgres.stop();

  expect(await check({ service: '' })).toEqual({ status: Status.NOT_SERVING });
  expect(await check({ service: '' })).toEqual({ status: Status.NOT_SERVING });
}, 30_000);

async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as { port: number };
  server.close();
  return port;
}
