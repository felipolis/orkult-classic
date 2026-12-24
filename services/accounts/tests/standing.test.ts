import { setTimeout as wait } from 'node:timers/promises';
import { LogInDenial } from '@orkult/contracts/accounts';
import { ERASING_SERVICES } from '@orkult/contracts/erasures';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { startAccounts, type TestAccounts, tokenIn } from './support/accounts.js';

const PASSWORD = 'pão de queijo';
const HOME = '203.0.113.7';
const DAY_MS = 24 * 60 * 60 * 1000;

let testAccounts: TestAccounts;

beforeAll(async () => {
  testAccounts = await startAccounts();
}, 120_000);

afterAll(() => testAccounts.stop());

beforeEach(async () => {
  await testAccounts.announced();
});

describe('a suspension', () => {
  test('ends the sessions and keeps the person out until the day', async () => {
    const { email, userId, session } = await newMember();
    const until = new Date(Date.now() + 7 * DAY_MS);

    expect(await testAccounts.suspendAccount({ userId, until })).toEqual({ suspended: true });

    expect(await testAccounts.getSession({ token: session })).toEqual({ account: undefined });
    expect(await tryPassword(email)).toEqual({
      outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_SUSPENDED },
      suspendedUntil: until,
    });
    expect(await testAccounts.getStanding({ userId })).toEqual({
      exists: true,
      suspendedUntil: until,
      removed: false,
    });
  });

  test('is only told to whoever knows the password', async () => {
    const { email, userId } = await newMember();
    await testAccounts.suspendAccount({ userId, until: new Date(Date.now() + DAY_MS) });

    expect(await tryPassword(email, 'not the password')).toEqual({
      outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_WRONG_EMAIL_OR_PASSWORD },
    });
  });

  test('a shorter suspension never cuts a longer one short; once over, the person is back', async () => {
    const { email, userId } = await newMember();
    const longer = new Date(Date.now() + 30 * DAY_MS);
    await testAccounts.suspendAccount({ userId, until: longer });
    await testAccounts.suspendAccount({ userId, until: new Date(Date.now() + DAY_MS) });
    expect((await testAccounts.getStanding({ userId })).suspendedUntil).toEqual(longer);

    await testAccounts.database.query(
      "UPDATE users SET suspended_until = now() - interval '1 second' WHERE id = $1",
      [userId],
    );
    expect((await tryPassword(email)).outcome?.$case).toBe('session');
  });

  test('no session opened at the same moment survives it', async () => {
    for (let round = 0; round < 10; round += 1) {
      const { email, userId } = await newMember();
      const [, ...logins] = await Promise.all([
        testAccounts.suspendAccount({ userId, until: new Date(Date.now() + DAY_MS) }),
        ...times(5, async (index) => {
          await wait(index * 3);
          return tryPassword(email);
        }),
      ]);
      for (const { outcome } of logins) {
        if (outcome?.$case !== 'session') continue;
        expect(await testAccounts.getSession({ token: outcome.value.token })).toEqual({
          account: undefined,
        });
      }
    }
  });
});

describe('a removal', () => {
  test('ends the sessions, is announced once and shows the 2008 notice at the door', async () => {
    const { email, userId, session } = await newMember();

    const answers = await Promise.all(times(4, () => testAccounts.removeAccount({ userId })));

    expect(answers).toEqual(times(4, () => ({ removed: true })));
    expect((await testAccounts.announced()).facts).toEqual([
      { $case: 'removed', value: { userId } },
    ]);
    expect(await testAccounts.getSession({ token: session })).toEqual({ account: undefined });
    expect(await tryPassword(email)).toEqual({
      outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_REMOVED },
    });
    expect(await testAccounts.getStanding({ userId })).toEqual({ exists: true, removed: true });
  });

  test('cannot be undone by deleting the account: what it left is kept for the law', async () => {
    const { userId } = await newMember();
    await testAccounts.removeAccount({ userId });

    const answer = await testAccounts.deleteAccount({
      userId,
      password: PASSWORD,
      clientAddress: HOME,
    });

    expect(answer).toEqual({
      outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_REMOVED },
    });
    expect((await testAccounts.announced()).facts).toEqual([
      { $case: 'removed', value: { userId } },
    ]);
  });

  test('a suspension cannot bring a removed account back', async () => {
    const { userId } = await newMember();
    await testAccounts.removeAccount({ userId });

    expect(
      await testAccounts.suspendAccount({ userId, until: new Date(Date.now() - 1000) }),
    ).toEqual({
      suspended: false,
    });
    expect(await testAccounts.getStanding({ userId })).toEqual({ exists: true, removed: true });
  });

  test('six months on, the account is erased and the others are told to erase', async () => {
    const { email, userId } = await newMember();
    await testAccounts.removeAccount({ userId });
    await testAccounts.announced();

    await testAccounts.checkDepartures();
    expect((await testAccounts.announced()).facts).toEqual([]);

    await testAccounts.database.query(
      "UPDATE departures SET erase_at = now() - interval '1 second' WHERE user_id = $1",
      [userId],
    );
    await Promise.all([testAccounts.checkDepartures(), testAccounts.checkDepartures()]);

    expect((await testAccounts.announced()).facts).toEqual([
      { $case: 'deleted', value: { userId } },
    ]);
    const { rowCount } = await testAccounts.database.query('SELECT FROM users WHERE email = $1', [
      email,
    ]);
    expect(rowCount).toBe(0);
  });

  test('of an account that does not exist changes nothing', async () => {
    expect(await testAccounts.removeAccount({ userId: '1234567890123456789' })).toEqual({
      removed: false,
    });
    expect(await testAccounts.getStanding({ userId: '1234567890123456789' })).toEqual({
      exists: false,
      removed: false,
    });
  });
});

describe('after a goodbye', () => {
  test('every service answers "erased", and the last answer ends the departure', async () => {
    const { userId } = await leaving();
    const [last, ...others] = ERASING_SERVICES;

    await Promise.all(others.map((service) => testAccounts.answerErased(userId, service)));
    // A second copy of an answer counts once.
    await testAccounts.answerErased(userId, others[0] ?? 'profiles');
    await until(async () => (await erasuresOf(userId)) === others.length);
    expect(await departed(userId)).toBe(true);

    await testAccounts.answerErased(userId, last);
    await until(async () => !(await departed(userId)));
  });

  test('a late answer for a finished departure is ignored', async () => {
    const { userId } = await leaving();
    await Promise.all(
      ERASING_SERVICES.map((service) => testAccounts.answerErased(userId, service)),
    );
    await until(async () => !(await departed(userId)));

    await testAccounts.answerErased(userId, 'profiles');
    await wait(500);
    expect(await departed(userId)).toBe(false);
  });

  test('the staff are warned once of the services still missing after 48 hours', async () => {
    const { userId } = await leaving();
    await testAccounts.answerErased(userId, 'profiles');
    await until(async () => (await erasuresOf(userId)) === 1);
    await testAccounts.database.query(
      "UPDATE departures SET erase_at = now() - interval '49 hours' WHERE user_id = $1",
      [userId],
    );

    await testAccounts.checkDepartures();
    await testAccounts.checkDepartures();

    const { rows } = await testAccounts.database.query(
      'SELECT overdue FROM departures WHERE user_id = $1',
      [userId],
    );
    expect(rows).toEqual([{ overdue: true }]);
  });
});

test('the safety filter is on until the person turns it off', async () => {
  const { userId, session } = await newMember();
  expect((await testAccounts.getSession({ token: session })).account?.safetyFilter).toBe(true);

  await testAccounts.setSafetyFilter({ userId, on: false });

  expect((await testAccounts.getSession({ token: session })).account?.safetyFilter).toBe(false);
  expect((await testAccounts.getAccount({ userId })).account?.safetyFilter).toBe(false);
});

let people = 0;
async function newMember(): Promise<{ email: string; userId: string; session: string }> {
  people += 1;
  const email = `standing${people}@example.com`;
  await testAccounts.signUp({ email, password: PASSWORD, language: 'pt-BR', clientAddress: email });
  const token = tokenIn((await testAccounts.announced()).emails[0]);
  const { outcome } = await testAccounts.confirmSignUp({
    token,
    password: PASSWORD,
    clientAddress: email,
  });
  if (outcome?.$case !== 'session') throw new Error(`no session: ${JSON.stringify(outcome)}`);
  const { account } = await testAccounts.getSession({ token: outcome.value.token });
  return { email, userId: account?.userId ?? '', session: outcome.value.token };
}

async function leaving() {
  const member = await newMember();
  await testAccounts.deleteAccount({
    userId: member.userId,
    password: PASSWORD,
    clientAddress: HOME,
  });
  return member;
}

function tryPassword(email: string, password = PASSWORD) {
  return testAccounts.logIn({ email, password, remember: false, clientAddress: HOME });
}

async function departed(userId: string): Promise<boolean> {
  const { rowCount } = await testAccounts.database.query(
    'SELECT FROM departures WHERE user_id = $1',
    [userId],
  );
  return rowCount === 1;
}

async function erasuresOf(userId: string): Promise<number> {
  const { rows } = await testAccounts.database.query(
    'SELECT count(*)::int AS count FROM erasures WHERE user_id = $1',
    [userId],
  );
  return rows[0].count;
}

async function until(condition: () => Promise<boolean>): Promise<void> {
  const deadline = Date.now() + 20_000;
  while (!(await condition())) {
    if (Date.now() > deadline) throw new Error('Never happened');
    await wait(100);
  }
}

function times<Result>(count: number, make: (index: number) => Result): Result[] {
  return Array.from({ length: count }, (_, index) => make(index));
}
