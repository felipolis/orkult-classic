import { HealthCheckResponse_ServingStatus as Status } from '@orkult/contracts/health';
import { LogInDenial, Role } from '@orkult/contracts/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { HERE, PASSWORD, startStaff, type TestStaff } from './support/staff.js';

let testStaff: TestStaff;

beforeAll(async () => {
  testStaff = await startStaff();
}, 120_000);

afterAll(() => testStaff.stop());

test('without Redis nobody comes in, but who is inside goes on', async () => {
  const lu = await testStaff.invited(await testStaff.owner(), Role.ROLE_MODERATOR);
  const code = await testStaff.freshCode(lu);
  await testStaff.redis.stop();

  expect(
    await testStaff.logIn({ email: lu.email, password: PASSWORD, code, clientAddress: HERE }),
  ).toEqual({
    outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS },
  });
  expect((await testStaff.getSession({ token: lu.session })).member).toBeDefined();
}, 30_000);

test('says so when the database goes away', async () => {
  await testStaff.postgres.stop();
  expect(await testStaff.checkHealth({ service: '' })).toEqual({ status: Status.NOT_SERVING });
}, 30_000);
