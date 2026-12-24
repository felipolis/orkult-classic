import { setTimeout as wait } from 'node:timers/promises';
import { status } from '@grpc/grpc-js';
import { ConfirmSignUpDenial, LogInDenial } from '@orkult/contracts/accounts';
import { Pool } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { ExpiredRowsCleaner, SIGN_INS_KEPT_DAYS } from '../src/lifecycle/expired-rows.cleaner.js';
import { startAccounts, type TestAccounts, tokenIn } from './support/accounts.js';

const PASSWORD = 'pão de queijo';
const HOME = '203.0.113.7';

let testAccounts: TestAccounts;

beforeAll(async () => {
  testAccounts = await startAccounts();
}, 120_000);

afterAll(() => testAccounts.stop());

beforeEach(async () => {
  await testAccounts.announced();
});

describe('signing up', () => {
  test('the account opens with the link, and the person comes in', async () => {
    const email = newEmail();
    await signUp(` ${email.toUpperCase()} `, PASSWORD, 'en');

    expect(await tryPassword(email)).toEqual(denied('WRONG_EMAIL_OR_PASSWORD'));

    const { emails } = await testAccounts.announced();
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: email, language: 'en', userId: undefined });
    const token = opened(await confirm(tokenIn(emails[0])));
    expect((await testAccounts.getSession({ token })).account).toMatchObject({
      email,
      language: 'en',
    });
  });

  test('an address that already has an account gets a notice, and the caller the same answer', async () => {
    const { email, userId } = await newMember();
    const answer = await signUp(email, 'another one', 'en');

    expect(answer).toEqual(await signUp(newEmail()));
    const { emails } = await testAccounts.announced();
    expect(emails[0]).toMatchObject({
      to: email,
      userId,
      language: 'pt-BR',
      email: { $case: 'alreadyMember' },
    });
    expect(await tryPassword(email, 'another one')).toEqual(denied('WRONG_EMAIL_OR_PASSWORD'));
  });

  test.each(['first', 'last'])(
    'a link asked for by a stranger, opened %s, gives them nothing',
    async (order) => {
      const email = newEmail();
      await signUp(email, 'from a stranger');
      await signUp(email);
      const [strangers, mine] = (await testAccounts.announced()).emails.map(tokenIn);

      if (order === 'last') await confirm(mine);
      // The owner of the mailbox opens it and types the only password they know.
      expect(await confirm(strangers)).toEqual(refused('WRONG_PASSWORD'));
      if (order === 'first') await confirm(mine);

      expect(await tryPassword(email, 'from a stranger')).toEqual(
        denied('WRONG_EMAIL_OR_PASSWORD'),
      );
      expect(await confirm(strangers, 'from a stranger')).toEqual(refused('ALREADY_MEMBER'));
      await logIn(email);
    },
  );

  test('a link opened many times at once makes one account', async () => {
    const email = newEmail();
    await signUp(email);
    const token = tokenIn((await testAccounts.announced()).emails[0]);

    const answers = await Promise.all(times(10, () => confirm(token)));

    expect(new Set(answers.map(opened)).size).toBe(10);
    const { rowCount } = await testAccounts.database.query('SELECT FROM users WHERE email = $1', [
      email,
    ]);
    expect(rowCount).toBe(1);
  });

  test('an id says nothing about who came before: 19 random digits', async () => {
    const ids: string[] = [];
    for (let made = 0; made < 5; made += 1) ids.push((await newMember()).userId);

    for (const id of ids) expect(id).toMatch(/^[12]\d{18}$/);
    const sorted = ids.map(BigInt).toSorted((a, b) => (a < b ? -1 : 1));
    const gaps = sorted.slice(1).map((id, index) => id - (sorted[index] as bigint));
    expect(gaps.every((gap) => gap > 1_000_000n)).toBe(true);
  });

  test('a made-up or old link opens nothing', async () => {
    const email = newEmail();
    await signUp(email);
    const token = tokenIn((await testAccounts.announced()).emails[0]);
    await testAccounts.database.query('UPDATE sign_ups SET expires_at = now() WHERE email = $1', [
      email,
    ]);

    expect(await confirm(token)).toEqual(refused('OLD_LINK'));
    expect(await confirm('made-up')).toEqual(refused('OLD_LINK'));
  });

  test('the link does not open the account once its password has changed', async () => {
    const email = newEmail();
    await signUp(email);
    const link = tokenIn((await testAccounts.announced()).emails[0]);
    await confirm(link);
    await reset(await askForLink(email), 'a brand new one');

    expect(await confirm(link)).toEqual(refused('ALREADY_MEMBER'));
  });

  test('nobody can fill a mailbox: 5 e-mails an hour, whatever comes after the "+"', async () => {
    const [name] = newEmail().split('@');
    const answers = await Promise.allSettled(
      times(20, (index) => signUp(`${name}+${index}@example.com`)),
    );

    expect(answers.filter(({ status }) => status === 'fulfilled')).toHaveLength(5);
    expect(answers.find(({ status }) => status === 'rejected')).toMatchObject({
      reason: { code: status.RESOURCE_EXHAUSTED },
    });
    expect((await testAccounts.announced()).emails).toHaveLength(5);
  });

  test('using up the sign-ups of someone does not take their way back in', async () => {
    const { email } = await newMember();
    await Promise.allSettled(times(10, () => signUp(email)));
    await testAccounts.announced();

    expect(await reset(await askForLink(email), 'a brand new one')).toEqual({ changed: true });
  });

  test('one place cannot write to everybody: 100 e-mails an hour', async () => {
    const answers = await Promise.allSettled(
      times(110, () =>
        testAccounts.requestPasswordReset({
          email: newEmail(),
          language: 'en',
          clientAddress: '192.0.2.1',
        }),
      ),
    );

    expect(answers.filter(({ status }) => status === 'fulfilled')).toHaveLength(100);
  });
});

describe('logging in', () => {
  test('the answer does not say whether the e-mail or the password is wrong', async () => {
    const { email } = await newMember();

    expect(await tryPassword(email, 'wrong')).toEqual(denied('WRONG_EMAIL_OR_PASSWORD'));
    expect(await tryPassword(newEmail())).toEqual(denied('WRONG_EMAIL_OR_PASSWORD'));
  });

  test('of 50 guesses at once, only 10 are checked; the owner still gets in from elsewhere', async () => {
    const { email } = await newMember();

    const answers = await Promise.all(times(50, () => tryPassword(email, 'a guess')));

    expect(answers.filter(isDenied('WRONG_EMAIL_OR_PASSWORD'))).toHaveLength(10);
    expect(answers.filter(isDenied('TOO_MANY_ATTEMPTS'))).toHaveLength(40);
    expect(await tryPassword(email)).toEqual(denied('TOO_MANY_ATTEMPTS'));
    await logIn(email, '198.51.100.20');
  });

  test('guesses from many addresses also have an end', async () => {
    const email = newEmail();
    const answers = await Promise.all(
      times(130, (index) => tryPassword(email, 'a guess', `198.51.100.${index}`)),
    );

    expect(answers.filter(isDenied('WRONG_EMAIL_OR_PASSWORD'))).toHaveLength(100);
  });

  test('"remember" makes the session last 30 days instead of one', async () => {
    const { email } = await newMember();
    const days = async (remember: boolean) => {
      const { outcome } = await testAccounts.logIn({
        email,
        password: PASSWORD,
        remember,
        clientAddress: HOME,
      });
      if (outcome?.$case !== 'session') throw new Error('not logged in');
      const left = (outcome.value.expiresAt?.getTime() ?? 0) - Date.now();
      return Math.round(left / 86_400_000);
    };

    expect(await days(false)).toBe(1);
    expect(await days(true)).toBe(30);
  });

  test('a session ends when the person leaves or when its time is over', async () => {
    const { email } = await newMember();
    const [left, expired, open] = [await logIn(email), await logIn(email), await logIn(email)];

    await testAccounts.logOut({ token: left });
    await testAccounts.database.query(
      "UPDATE sessions SET expires_at = now() WHERE token_hash = sha256(convert_to($1, 'UTF8'))",
      [expired],
    );

    expect(await testAccounts.getSession({ token: left })).toEqual({ account: undefined });
    expect(await testAccounts.getSession({ token: expired })).toEqual({ account: undefined });
    expect((await testAccounts.getSession({ token: open })).account?.email).toBe(email);
  });

  test('the chosen language stays with the account', async () => {
    const { email, userId } = await newMember();
    await testAccounts.setLanguage({ userId, language: 'en' });

    expect((await testAccounts.getSession({ token: await logIn(email) })).account?.language).toBe(
      'en',
    );
  });
});

describe('a forgotten password', () => {
  test('the link changes it, closes the sessions and tells the owner', async () => {
    const { email, userId } = await newMember();
    const session = await logIn(email);
    const token = await askForLink(email);

    expect(await reset(token, 'a brand new one')).toEqual({ changed: true });

    expect(await testAccounts.getSession({ token: session })).toEqual({ account: undefined });
    expect(await tryPassword(email)).toEqual(denied('WRONG_EMAIL_OR_PASSWORD'));
    await logIn(email, HOME, 'a brand new one');
    expect((await testAccounts.announced()).emails).toMatchObject([
      { to: email, userId, email: { $case: 'passwordChanged' } },
    ]);
  });

  test('links opened at the same time change it only once', async () => {
    const { email } = await newMember();
    const links = [await askForLink(email), await askForLink(email), await askForLink(email)];

    const answers = await Promise.all(
      times(15, (index) => reset(links[index % 3] as string, `new password ${index}`)),
    );

    expect(answers.filter(({ changed }) => changed)).toHaveLength(1);
    expect((await testAccounts.announced()).emails).toHaveLength(1);
  });

  test('no session born from the old password survives the change', async () => {
    const { email, userId } = await newMember();
    const token = await askForLink(email);

    // From many addresses, so the limit of attempts stays out of the way.
    const logIns = times(40, (index) => tryPassword(email, PASSWORD, `198.51.100.${index}`));
    await Promise.all([...logIns, reset(token, 'a brand new one')]);

    const { rowCount } = await testAccounts.database.query(
      'SELECT FROM sessions WHERE user_id = $1',
      [userId],
    );
    expect(rowCount).toBe(0);
  });

  test('someone blocked by too many guesses gets back in through the link', async () => {
    const { email } = await newMember();
    await Promise.all(times(12, () => tryPassword(email, 'a guess')));
    await reset(await askForLink(email), 'a brand new one');

    await logIn(email, HOME, 'a brand new one');
  });

  test('an address without an account gets a notice, and the caller the same answer', async () => {
    const email = newEmail();

    expect(
      await testAccounts.requestPasswordReset({ email, language: 'en', clientAddress: newPlace() }),
    ).toEqual({});
    expect((await testAccounts.announced()).emails).toMatchObject([
      { to: email, language: 'en', userId: undefined, email: { $case: 'noAccount' } },
    ]);
  });

  test('an old link changes nothing', async () => {
    const { email, userId } = await newMember();
    const token = await askForLink(email);
    await testAccounts.database.query(
      'UPDATE password_resets SET expires_at = now() WHERE user_id = $1',
      [userId],
    );

    expect(await reset(token, 'a brand new one')).toEqual({ changed: false });
    await logIn(email);
  });
});

describe('leaving Orkult', () => {
  test('asks for the password again', async () => {
    const { email, userId } = await newMember();
    const answer = await testAccounts.deleteAccount({
      userId,
      password: 'wrong',
      clientAddress: HOME,
    });

    expect(answer).toEqual(denied('WRONG_EMAIL_OR_PASSWORD'));
    await logIn(email);
  });

  test('erases everything, tells the others once, and an old link does not bring it back', async () => {
    const email = newEmail();
    await signUp(email);
    const link = tokenIn((await testAccounts.announced()).emails[0]);
    const session = opened(await confirm(link));
    const userId = (await testAccounts.getSession({ token: session })).account?.userId ?? '';

    const request = { userId, password: PASSWORD, clientAddress: HOME };
    await Promise.all(times(5, () => testAccounts.deleteAccount(request)));

    expect((await testAccounts.announced()).facts).toEqual([
      { $case: 'deleted', value: { userId } },
    ]);
    expect(await testAccounts.getSession({ token: session })).toEqual({ account: undefined });
    expect(await confirm(link)).toEqual(refused('OLD_LINK'));
    expect(await tryPassword(email)).toEqual(denied('WRONG_EMAIL_OR_PASSWORD'));
  });

  test('links opened during the goodbye do not bring the account back', async () => {
    for (let round = 0; round < 10; round += 1) {
      const email = newEmail();
      await signUp(email);
      const link = tokenIn((await testAccounts.announced()).emails[0]);
      const session = opened(await confirm(link));
      const userId = (await testAccounts.getSession({ token: session })).account?.userId ?? '';

      await Promise.all([
        ...times(8, async (index) => {
          await wait(index * 5);
          await confirm(link);
        }),
        testAccounts.deleteAccount({ userId, password: PASSWORD, clientAddress: HOME }),
      ]);

      const { rowCount } = await testAccounts.database.query('SELECT FROM users WHERE email = $1', [
        email,
      ]);
      expect(rowCount).toBe(0);
    }
  });

  test('an old password does not erase an account that is changing it', async () => {
    for (let round = 0; round < 10; round += 1) {
      await testAccounts.announced();
      const { email, userId } = await newMember();
      const token = await askForLink(email);
      const [change, goodbye] = await Promise.all([
        reset(token, 'a brand new one'),
        testAccounts.deleteAccount({ userId, password: PASSWORD, clientAddress: HOME }),
      ]);

      // One of the two wins, never both.
      expect(change.changed).toBe(goodbye.outcome?.$case !== 'erased');
    }
  });
});

describe('the access log', () => {
  const signIns = async (userId: string) =>
    (
      await testAccounts.database.query<{ clientAddress: string }>(
        `SELECT client_address AS "clientAddress" FROM sign_ins
         WHERE user_id = $1 ORDER BY signed_in_at`,
        [userId],
      )
    ).rows.map(({ clientAddress }) => clientAddress);

  test('keeps each log-in, the first one included, with its address; a wrong password none', async () => {
    const { email, userId } = await newMember();
    await logIn(email, '198.51.100.40');
    await tryPassword(email, 'wrong', '198.51.100.41');

    expect(await signIns(userId)).toEqual([HOME, '198.51.100.40']);
  });

  test('outlives the account for six months, then goes', async () => {
    const { userId } = await newMember();
    await testAccounts.deleteAccount({ userId, password: PASSWORD, clientAddress: HOME });
    expect(await signIns(userId)).toEqual([HOME]);

    await testAccounts.database.query(
      `UPDATE sign_ins SET signed_in_at = now() - make_interval(days => $2) WHERE user_id = $1`,
      [userId, SIGN_INS_KEPT_DAYS - 1],
    );
    await new ExpiredRowsCleaner(testAccounts.database as Pool).clean();
    expect(await signIns(userId)).toEqual([HOME]);

    await testAccounts.database.query(
      `UPDATE sign_ins SET signed_in_at = now() - make_interval(days => $2) WHERE user_id = $1`,
      [userId, SIGN_INS_KEPT_DAYS],
    );
    await new ExpiredRowsCleaner(testAccounts.database as Pool).clean();
    expect(await signIns(userId)).toEqual([]);
  });
});

test.each([
  ['e-mail', { email: 'not an e-mail', password: PASSWORD, language: 'pt-BR' }],
  ['short password', { email: 'ana@example.com', password: 'secret1', language: 'pt-BR' }],
  ['huge password', { email: 'ana@example.com', password: 'x'.repeat(129), language: 'pt-BR' }],
  ['language', { email: 'ana@example.com', password: PASSWORD, language: 'fr' }],
])('refuses a wrong %s without repeating what was sent', async (_, request) => {
  const refusal = testAccounts.signUp({ ...request, clientAddress: newPlace() });

  await expect(refusal).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  await expect(refusal).rejects.not.toThrow(request.password);
});

test('the outbox is always empty, and what has expired is thrown away', async () => {
  await signUp(newEmail());
  await testAccounts.database.query('UPDATE sign_ups SET expires_at = now()');
  await new ExpiredRowsCleaner(testAccounts.database as Pool).clean();

  const { rows } = await testAccounts.database.query(
    'SELECT (SELECT count(*) FROM outbox) AS outbox, (SELECT count(*) FROM sign_ups) AS sign_ups',
  );
  expect(rows).toEqual([{ outbox: '0', sign_ups: '0' }]);
});

function times<Result>(count: number, make: (index: number) => Result): Result[] {
  return Array.from({ length: count }, (_, index) => make(index));
}

let people = 0;
function newEmail(): string {
  people += 1;
  return `person${people}@example.com`;
}

async function newMember(): Promise<{ email: string; userId: string }> {
  const email = newEmail();
  await signUp(email);
  await confirm(tokenIn((await testAccounts.announced()).emails[0]));
  const { rows } = await testAccounts.database.query('SELECT id FROM users WHERE email = $1', [
    email,
  ]);
  return { email, userId: rows[0].id };
}

let places = 0;
/** Each request from its own place, so the limit by place only matters in its own test. */
function newPlace(): string {
  places += 1;
  return `place-${places}`;
}

function signUp(email: string, password = PASSWORD, language = 'pt-BR') {
  return testAccounts.signUp({ email, password, language, clientAddress: newPlace() });
}

function confirm(token: string | undefined, password = PASSWORD) {
  return testAccounts.confirmSignUp({ token: token ?? '', password, clientAddress: HOME });
}

function opened({ outcome }: Awaited<ReturnType<typeof confirm>>): string {
  if (outcome?.$case !== 'session') throw new Error(`no session: ${JSON.stringify(outcome)}`);
  return outcome.value.token;
}

function tryPassword(email: string, password = PASSWORD, clientAddress = HOME) {
  return testAccounts.logIn({ email, password, remember: false, clientAddress });
}

async function logIn(email: string, from = HOME, password = PASSWORD): Promise<string> {
  const { outcome } = await tryPassword(email, password, from);
  if (outcome?.$case !== 'session') throw new Error(`not logged in: ${JSON.stringify(outcome)}`);
  return outcome.value.token;
}

async function askForLink(email: string): Promise<string> {
  await testAccounts.requestPasswordReset({ email, language: 'pt-BR', clientAddress: newPlace() });
  return tokenIn((await testAccounts.announced()).emails[0]);
}

function reset(token: string, password: string) {
  return testAccounts.resetPassword({ token, password, clientAddress: HOME });
}

type Denial = 'WRONG_EMAIL_OR_PASSWORD' | 'TOO_MANY_ATTEMPTS';

function denied(denial: Denial) {
  return { outcome: { $case: 'denial', value: LogInDenial[`LOG_IN_DENIAL_${denial}`] } };
}

function refused(denial: 'OLD_LINK' | 'WRONG_PASSWORD' | 'ALREADY_MEMBER') {
  const value = ConfirmSignUpDenial[`CONFIRM_SIGN_UP_DENIAL_${denial}`];
  return { outcome: { $case: 'denial', value } };
}

function isDenied(denial: Denial) {
  const { value } = denied(denial).outcome;
  return ({ outcome }: Awaited<ReturnType<TestAccounts['logIn']>>) => outcome?.value === value;
}
