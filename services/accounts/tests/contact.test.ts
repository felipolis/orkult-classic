import { status } from '@grpc/grpc-js';
import { KnowsEmailAnswer } from '@orkult/contracts/accounts';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { startAccounts, type TestAccounts, tokenIn } from './support/accounts.js';

const PASSWORD = 'pão de queijo';

let testAccounts: TestAccounts;

beforeAll(async () => {
  testAccounts = await startAccounts();
}, 120_000);

afterAll(() => testAccounts.stop());

let count = 0;
function next(): number {
  count += 1;
  return count;
}

const newAddress = () => `contact${next()}@example.com`;
const newPlace = () => `203.0.113.${next()}`;

async function newMember(): Promise<{ email: string; userId: string }> {
  const email = newAddress();
  await testAccounts.signUp({
    email,
    password: PASSWORD,
    language: 'pt-BR',
    clientAddress: newPlace(),
  });
  const token = await newestLink();
  await testAccounts.confirmSignUp({ token, password: PASSWORD, clientAddress: newPlace() });
  const { rows } = await testAccounts.database.query('SELECT id FROM users WHERE email = $1', [
    email,
  ]);
  return { email, userId: rows[0].id };
}

const ask = (userId: string, email: string) =>
  testAccounts.requestContactEmail({ userId, email, clientAddress: newPlace() });

/** Asks for the change and gives the secret of its link. */
async function linkFor(userId: string, email: string): Promise<string> {
  await ask(userId, email);
  return newestLink();
}

/** The secret of the last e-mail that carries one: notices may wait before it. */
async function newestLink(): Promise<string> {
  const { emails } = await testAccounts.announced();
  return tokenIn(emails.findLast(({ email }) => email && 'token' in email.value));
}

const accountOf = async (userId: string) => (await testAccounts.getAccount({ userId })).account;

test('the notices move only once the link is opened; the login stays, and the old address hears of it', async () => {
  const { email, userId } = await newMember();
  const address = newAddress();
  expect(await accountOf(userId)).toMatchObject({ email, contactEmail: email });

  await ask(userId, ` ${address.toUpperCase()} `);
  const { emails } = await testAccounts.announced();
  expect(emails).toMatchObject([{ to: address, userId, email: { $case: 'confirmContact' } }]);
  expect(await accountOf(userId)).toMatchObject({
    contactEmail: email,
    pendingContactEmail: address,
  });

  const token = tokenIn(emails[0]);
  expect(await testAccounts.confirmContactEmail({ userId, token })).toEqual({ changed: true });
  expect(await accountOf(userId)).toMatchObject({
    email,
    contactEmail: address,
    pendingContactEmail: undefined,
  });
  expect((await testAccounts.announced()).emails).toMatchObject([
    { to: email, userId, email: { $case: 'contactChanged' } },
  ]);
});

test('the link works for nobody else, once, and only while it is new', async () => {
  const [member, stranger] = [await newMember(), await newMember()];
  const first = await linkFor(member.userId, newAddress());
  const second = await linkFor(member.userId, newAddress());
  const confirm = (userId: string, token: string) =>
    testAccounts.confirmContactEmail({ userId, token }).then(({ changed }) => changed);

  expect(await confirm(stranger.userId, second)).toBe(false);
  // Another request took the place of the first.
  expect(await confirm(member.userId, first)).toBe(false);
  const answers = await Promise.all(
    Array.from({ length: 10 }, () => confirm(member.userId, second)),
  );
  expect(answers.filter(Boolean)).toHaveLength(1);

  const old = await linkFor(member.userId, newAddress());
  await testAccounts.database.query('UPDATE contact_changes SET expires_at = now()');
  expect(await confirm(member.userId, old)).toBe(false);
  // The home page still asks to verify it.
  expect((await accountOf(member.userId))?.pendingContactEmail).toBeDefined();
});

test('the address in use gives the change up, and the one of the login needs no link', async () => {
  const { email, userId } = await newMember();
  const address = newAddress();
  await testAccounts.confirmContactEmail({ userId, token: await linkFor(userId, address) });
  await linkFor(userId, newAddress());
  await testAccounts.announced();

  await ask(userId, address);
  expect(await accountOf(userId)).toMatchObject({
    contactEmail: address,
    pendingContactEmail: undefined,
  });
  await ask(userId, email);
  expect((await accountOf(userId))?.contactEmail).toBe(email);
  expect((await testAccounts.announced()).emails).toEqual([]);
});

test('nobody can fill a mailbox with these e-mails', async () => {
  const { userId } = await newMember();
  const address = newAddress();
  for (let tries = 0; tries < 5; tries += 1) await ask(userId, address);
  await expect(ask(userId, address)).rejects.toMatchObject({ code: status.RESOURCE_EXHAUSTED });
});

test('requests and links at the same moment never lock each other', async () => {
  const { userId } = await newMember();
  const token = await linkFor(userId, newAddress());
  await Promise.all(
    Array.from({ length: 12 }, (_, index) =>
      index % 2 ? ask(userId, newAddress()) : testAccounts.confirmContactEmail({ userId, token }),
    ),
  );
  expect(await accountOf(userId)).toBeDefined();
});

test('whoever types the address of the login or of the notices knows the person, and nobody guesses', async () => {
  const [ana, bia] = [await newMember(), await newMember()];
  const address = newAddress();
  await testAccounts.confirmContactEmail({
    userId: ana.userId,
    token: await linkFor(ana.userId, address),
  });
  const knows = async (email: string, askerId = bia.userId) =>
    (await testAccounts.knowsEmail({ askerId, userId: ana.userId, email })).answer;

  expect(await knows(ana.email.toUpperCase())).toBe(KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_YES);
  expect(await knows(address)).toBe(KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_YES);
  expect(await knows(bia.email)).toBe(KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_NO);

  const guesses = await Promise.all(Array.from({ length: 30 }, () => knows(newAddress())));
  expect(guesses.filter((each) => each === KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_NO)).toHaveLength(
    17,
  );
  // Past the limit not even the right one is told.
  expect(await knows(ana.email)).toBe(KnowsEmailAnswer.KNOWS_EMAIL_ANSWER_TOO_MANY);
});
