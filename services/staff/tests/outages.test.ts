import { HealthCheckResponse_ServingStatus as Status } from '@orkult/contracts/health';
import { LogInDenial, Role } from '@orkult/contracts/staff';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { type Equipe, HERE, PASSWORD, startEquipe } from './support/equipe.js';

let equipe: Equipe;

beforeAll(async () => {
  equipe = await startEquipe();
}, 120_000);

afterAll(() => equipe.stop());

test('without Redis nobody comes in, but who is inside goes on', async () => {
  const lu = await equipe.invited(await equipe.owner(), Role.ROLE_MODERATOR);
  const code = await equipe.freshCode(lu);
  await equipe.redis.stop();

  expect(
    await equipe.logIn({ email: lu.email, password: PASSWORD, code, clientAddress: HERE }),
  ).toEqual({
    outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS },
  });
  expect((await equipe.getSession({ token: lu.session })).member).toBeDefined();
}, 30_000);

test('says so when the database goes away', async () => {
  await equipe.postgres.stop();
  expect(await equipe.checkHealth({ service: '' })).toEqual({ status: Status.NOT_SERVING });
}, 30_000);
