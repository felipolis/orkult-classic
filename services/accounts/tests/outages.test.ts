import { HealthCheckResponse_ServingStatus as Status } from '@orkult/contracts/health';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Contas, startContas } from './support/contas.js';

let contas: Contas;

beforeAll(async () => {
  contas = await startContas();
}, 120_000);

afterAll(() => contas.stop());

test('is healthy while its database answers', async () => {
  const checks = Array.from({ length: 50 }, () => contas.checkHealth({ service: '' }));

  expect(await Promise.all(checks)).toEqual(Array(50).fill({ status: Status.SERVING }));
});

test('without Redis, people still sign up: only the limits are off', async () => {
  await contas.redis.stop();
  const email = 'ana@example.com';

  await contas.signUp({ email, password: 'pão de queijo', language: 'pt-BR', clientAddress: '' });

  expect((await contas.announced()).emails).toMatchObject([{ to: email }]);
}, 30_000);

test('keeps running and says so when the database goes away', async () => {
  await contas.postgres.stop();

  expect(await contas.checkHealth({ service: '' })).toEqual({ status: Status.NOT_SERVING });
  expect(await contas.checkHealth({ service: '' })).toEqual({ status: Status.NOT_SERVING });
}, 30_000);
