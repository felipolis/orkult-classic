import { HealthCheckResponse_ServingStatus as Status } from '@orkult/contracts/health';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAccounts, type TestAccounts } from './support/accounts.js';

let testAccounts: TestAccounts;

beforeAll(async () => {
  testAccounts = await startAccounts();
}, 120_000);

afterAll(() => testAccounts.stop());

test('is healthy while its database answers', async () => {
  const checks = Array.from({ length: 50 }, () => testAccounts.checkHealth({ service: '' }));

  expect(await Promise.all(checks)).toEqual(Array(50).fill({ status: Status.SERVING }));
});

test('without Redis, people still sign up: only the limits are off', async () => {
  await testAccounts.redis.stop();
  const email = 'ana@example.com';

  await testAccounts.signUp({
    email,
    password: 'pão de queijo',
    language: 'pt-BR',
    clientAddress: '',
  });

  expect((await testAccounts.announced()).emails).toMatchObject([{ to: email }]);
}, 30_000);

test('keeps running and says so when the database goes away', async () => {
  await testAccounts.postgres.stop();

  expect(await testAccounts.checkHealth({ service: '' })).toEqual({ status: Status.NOT_SERVING });
  expect(await testAccounts.checkHealth({ service: '' })).toEqual({ status: Status.NOT_SERVING });
}, 30_000);
