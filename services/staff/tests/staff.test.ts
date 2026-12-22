import { randomUUID } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import {
  LogInDenial,
  type LogInRequest,
  type LogInResponse,
  RecordStep,
  Role,
  TakeAccessDenial,
} from '@orkult/contracts/staff';
import { inTransaction } from '@orkult/service-kit';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { giveNewAccess } from '../src/access/access-link.js';
import { Sealed } from '../src/codes/sealed.js';
import { codeOf, stepAt } from '../src/codes/totp.js';
import { PRINTED_LINK_MS } from '../src/lifecycle/lifetimes.js';
import { currentOwner, newOwner } from '../src/owner/owner.js';
import {
  type Equipe,
  HERE,
  PASSWORD,
  type Someone,
  startEquipe,
  tokenIn,
} from './support/equipe.js';

const { ROLE_MODERATOR, ROLE_ADMINISTRATOR, ROLE_OWNER } = Role;
const WRONG = { outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_WRONG } };
const TOO_MANY = {
  outcome: { $case: 'denial', value: LogInDenial.LOG_IN_DENIAL_TOO_MANY_ATTEMPTS },
};
const FORBIDDEN = { code: status.PERMISSION_DENIED };

let equipe: Equipe;
let owner: Someone;

beforeAll(async () => {
  equipe = await startEquipe();
  owner = await equipe.owner();
}, 120_000);

afterAll(() => equipe.stop());

beforeEach(async () => {
  await equipe.emails();
});

describe('coming in', () => {
  test('takes the e-mail, the password and the code, and says nothing of which was wrong', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    const code = await equipe.freshCode(lu);

    expect(await logIn(lu, { password: 'another password' })).toEqual(WRONG);
    expect(await logIn(lu, { code: '000000' })).toEqual(WRONG);
    expect(await logIn(lu, { email: 'nobody@example.com', code })).toEqual(WRONG);

    // Typed as the phone shows it, in two halves.
    const { outcome } = await logIn(lu, { code: `${code.slice(0, 3)} ${code.slice(3)}` });
    expect(outcome?.$case).toBe('session');
    const token = outcome?.$case === 'session' ? outcome.value.token : '';
    expect((await equipe.getSession({ token })).member).toEqual({
      memberId: lu.memberId,
      email: lu.email,
      name: 'Lu',
      role: ROLE_MODERATOR,
    });
  });

  test('a code opens the panel once, even sent many times at once', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    const code = await equipe.freshCode(lu);

    const results = await Promise.all(Array.from({ length: 5 }, () => logIn(lu, { code })));

    expect(results.filter(({ outcome }) => outcome?.$case === 'session')).toHaveLength(1);
  });

  test('the code that connected the phone does not also open the panel', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    const { rows } = await equipe.database.query<{ step: string }>(
      'SELECT last_code_step AS step FROM members WHERE id = $1',
      [lu.memberId],
    );
    expect(await logIn(lu, { code: codeOf(lu.phone, Number(rows[0]?.step)) })).toEqual(WRONG);
  });

  test('ten wrong codes with the right password stop the account, and warn once', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    await equipe.emails();
    for (let attempt = 0; attempt < 10; attempt++) {
      // Each from another address: the limit is of the account.
      const clientAddress = `198.51.100.${attempt}`;
      expect(await logIn(lu, { code: '000000', clientAddress })).toEqual(WRONG);
    }

    const code = await equipe.freshCode(lu);
    expect(await logIn(lu, { code, clientAddress: '198.51.100.99' })).toEqual(TOO_MANY);
    expect(await equipe.emails()).toMatchObject([
      {
        to: lu.email,
        email: { $case: 'staffWrongCode', value: { clientAddress: '198.51.100.0' } },
      },
    ]);
    // What was open stays open: a stranger cannot throw someone out.
    expect((await equipe.getSession({ token: lu.session })).member).toBeDefined();
  });

  test('ten wrong passwords from one place stop only that place', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    const clientAddress = '192.0.2.1';
    await Promise.all(
      Array.from({ length: 10 }, () => logIn(lu, { password: 'wrong', clientAddress })),
    );
    const code = await equipe.freshCode(lu);

    expect(await logIn(lu, { code, clientAddress })).toEqual(TOO_MANY);
    expect((await logIn(lu, { code })).outcome?.$case).toBe('session');
  });

  test.each([
    ['an hour alone', "last_seen_at = now() - interval '61 minutes'"],
    ['its twelve hours', "expires_at = now() - interval '1 second'"],
  ])('a session ends after %s, and is thrown away', async (_, change) => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    await equipe.database.query(`UPDATE sessions SET ${change} WHERE member_id = $1`, [
      lu.memberId,
    ]);

    expect((await equipe.getSession({ token: lu.session })).member).toBeUndefined();
    await equipe.clean();
    expect(await sessionsOf(lu)).toBe(0);
  });

  test('a session in use does not end for rest', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    const seen = (minutes: number) =>
      equipe.database.query(
        `UPDATE sessions SET last_seen_at = last_seen_at - interval '${minutes} minutes'
         WHERE member_id = $1`,
        [lu.memberId],
      );
    await seen(50);
    expect((await equipe.getSession({ token: lu.session })).member).toBeDefined();
    await seen(50);
    expect((await equipe.getSession({ token: lu.session })).member).toBeDefined();
  });

  test('leaving ends the session', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    await equipe.logOut({ token: lu.session, clientAddress: HERE });
    expect((await equipe.getSession({ token: lu.session })).member).toBeUndefined();
  });
});

describe('the link of an invitation', () => {
  test('shows whose it is, works once and tells the person', async () => {
    const token = await invite(owner, ROLE_ADMINISTRATOR);
    const { access } = await equipe.getAccess({ token });
    expect(access).toMatchObject({ name: '', role: ROLE_ADMINISTRATOR });

    const lu = await equipe.takeLink(token);
    expect(await equipe.emails()).toMatchObject([
      { to: lu.email, email: { $case: 'staffAccessTaken' } },
    ]);
    expect((await equipe.getAccess({ token })).access).toBeUndefined();
    expect(await take(token, lu.phone)).toBe(TakeAccessDenial.TAKE_ACCESS_DENIAL_LINK_GONE);
  });

  test('two tabs at once: one takes it', async () => {
    const token = await invite(owner, ROLE_MODERATOR);
    const taken = await Promise.allSettled([equipe.takeLink(token), equipe.takeLink(token)]);
    expect(taken.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  test('a wrong code or an easy password does not spend it', async () => {
    const token = await invite(owner, ROLE_MODERATOR);
    const nobodys = Buffer.alloc(20);

    expect(await take(token, nobodys)).toBe(TakeAccessDenial.TAKE_ACCESS_DENIAL_WRONG_CODE);
    expect(await take(token, nobodys, 'orkult-senha-1234')).toBe(
      TakeAccessDenial.TAKE_ACCESS_DENIAL_EASY_PASSWORD,
    );
    await expect(take(token, nobodys, 'short')).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
    await equipe.takeLink(token);
  });

  test('ends in a day', async () => {
    const token = await invite(owner, ROLE_MODERATOR);
    await equipe.database.query(
      "UPDATE access_links SET expires_at = expires_at - interval '24 hours'",
    );
    expect((await equipe.getAccess({ token })).access).toBeUndefined();
  });

  test('nobody without a password and a phone is of the staff yet', async () => {
    await invite(owner, ROLE_MODERATOR);
    const { members } = await equipe.listMembers({ staffId: owner.memberId });
    const waiting = members.find(({ linkExpiresAt }) => linkExpiresAt)?.member;
    expect(waiting).toBeDefined();
    expect((await equipe.getMember({ memberId: waiting?.memberId ?? '' })).member).toBeUndefined();
  });
});

describe('the roles', () => {
  test('each one invites, renews and removes only who is below', async () => {
    const admin = await equipe.invited(owner, ROLE_ADMINISTRATOR);
    const peer = await equipe.invited(owner, ROLE_ADMINISTRATOR);
    const moderator = await equipe.invited(admin, ROLE_MODERATOR);
    const other = await equipe.invited(admin, ROLE_MODERATOR);

    const refused: [Someone, Someone][] = [
      [admin, peer],
      [admin, owner],
      [admin, admin],
      [owner, owner],
      [moderator, other],
      [moderator, moderator],
      [moderator, owner],
    ];
    for (const [by, about] of refused) {
      const change = { staffId: by.memberId, memberId: about.memberId, clientAddress: HERE };
      await expect(equipe.removeMember(change)).rejects.toMatchObject(FORBIDDEN);
      await expect(equipe.renewAccess(change)).rejects.toMatchObject(FORBIDDEN);
    }
    await expect(invite(admin, ROLE_ADMINISTRATOR)).rejects.toMatchObject(FORBIDDEN);
    await expect(invite(moderator, ROLE_MODERATOR)).rejects.toMatchObject(FORBIDDEN);
    // No call makes an owner, not even one of the owner.
    await expect(invite(owner, ROLE_OWNER)).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });

    for (const staffId of [moderator.memberId, randomUUID()]) {
      await expect(equipe.listMembers({ staffId })).rejects.toMatchObject(FORBIDDEN);
      await expect(equipe.listRecord({ staffId, after: '' })).rejects.toMatchObject(FORBIDDEN);
    }
  });

  test('someone removed is out at once, and may be invited again as someone new', async () => {
    const lu = await equipe.invited(owner, ROLE_ADMINISTRATOR);
    const below = await equipe.invited(lu, ROLE_MODERATOR);
    const change = { staffId: owner.memberId, memberId: lu.memberId, clientAddress: HERE };

    expect(await equipe.removeMember(change)).toEqual({ removed: true });
    expect(await equipe.removeMember(change)).toEqual({ removed: false });
    expect(await equipe.renewAccess(change)).toEqual({ renewed: false });

    expect((await equipe.getSession({ token: lu.session })).member).toBeUndefined();
    expect((await equipe.getMember({ memberId: lu.memberId })).member).toBeUndefined();
    expect(await logIn(lu, { code: await equipe.freshCode(lu) })).toEqual(WRONG);
    await expect(
      equipe.removeMember({ ...change, staffId: lu.memberId, memberId: below.memberId }),
    ).rejects.toMatchObject(FORBIDDEN);
    // The record still has a name to show.
    expect(await equipe.getNames({ memberIds: [lu.memberId] })).toEqual({
      names: [{ memberId: lu.memberId, name: 'Lu' }],
    });

    const again = { staffId: owner.memberId, role: ROLE_MODERATOR, clientAddress: HERE };
    expect(await equipe.invite({ ...again, email: lu.email })).toEqual({ invited: true });
    expect(await equipe.invite({ ...again, email: lu.email.toUpperCase() })).toEqual({
      invited: false,
    });
  });

  test('a new access ends the old one, and its link is the only one that works', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    await equipe.emails();
    const change = { staffId: owner.memberId, memberId: lu.memberId, clientAddress: HERE };
    expect(await equipe.renewAccess(change)).toEqual({ renewed: true });
    expect(await equipe.renewAccess(change)).toEqual({ renewed: true });

    expect((await equipe.getSession({ token: lu.session })).member).toBeUndefined();
    expect(await logIn(lu, { code: await equipe.freshCode(lu) })).toEqual(WRONG);

    const [first, second] = await equipe.emails();
    expect(second).toMatchObject({ to: lu.email, email: { $case: 'staffAccessRenewed' } });
    expect((await equipe.getAccess({ token: tokenIn(first) })).access).toBeUndefined();
    const back = await equipe.takeLink(tokenIn(second));
    expect(back.memberId).toBe(lu.memberId);
    expect(back.phone).not.toEqual(lu.phone);
  });

  test('an administrator removed while they invite brings nobody in', async () => {
    const admin = await equipe.invited(owner, ROLE_ADMINISTRATOR);
    const change = { staffId: owner.memberId, memberId: admin.memberId, clientAddress: HERE };
    const email = equipe.newEmail();
    const invitation = { staffId: admin.memberId, role: ROLE_MODERATOR, clientAddress: HERE };

    const [, invited] = await Promise.allSettled([
      equipe.removeMember(change),
      equipe.invite({ ...invitation, email }),
    ]);

    // Either it came first, whole, or it did not happen.
    const { members } = await equipe.listMembers({ staffId: owner.memberId });
    expect(members.some(({ member }) => member?.email === email)).toBe(
      invited.status === 'fulfilled',
    );
  });
});

describe('the owner', () => {
  test('is made once, and is the only one', async () => {
    const make = (email: string) =>
      inTransaction(equipe.database, (transaction) => newOwner(transaction, email));
    await expect(make('another@example.com')).rejects.toThrow('already is an owner');

    const { members } = await equipe.listMembers({ staffId: owner.memberId });
    expect(members.filter(({ member }) => member?.role === ROLE_OWNER)).toHaveLength(1);
    expect(members[0]?.member?.memberId).toBe(owner.memberId);
  });

  test('recovers the access with a new link, and the old one ends', async () => {
    const token = await inTransaction(equipe.database, async (transaction) => {
      const { id } = await currentOwner(transaction);
      return (await giveNewAccess(transaction, new Sealed(), id, PRINTED_LINK_MS)).token;
    });
    expect((await equipe.getSession({ token: owner.session })).member).toBeUndefined();

    owner = await equipe.takeLink(token, 'Dona');
    expect((await equipe.getMember({ memberId: owner.memberId })).member?.role).toBe(ROLE_OWNER);
  });
});

describe('the record', () => {
  test('says who did what to whom and from where, newest first', async () => {
    const lu = await equipe.invited(owner, ROLE_MODERATOR);
    await logIn(lu, { code: '000000' });
    await logIn(lu, { code: await equipe.freshCode(lu) });
    await equipe.logOut({ token: lu.session, clientAddress: HERE });
    const change = { staffId: owner.memberId, memberId: lu.memberId, clientAddress: HERE };
    await equipe.renewAccess(change);
    await equipe.removeMember(change);

    const { entries } = await equipe.listRecord({ staffId: owner.memberId, after: '' });
    const byOwner = { staffId: owner.memberId, aboutId: lu.memberId, clientAddress: HERE };
    const byLu = { staffId: lu.memberId, aboutId: '', clientAddress: HERE };
    expect(entries.slice(0, 7)).toMatchObject([
      { step: RecordStep.RECORD_STEP_REMOVED, ...byOwner },
      { step: RecordStep.RECORD_STEP_RENEWED_ACCESS, ...byOwner },
      { step: RecordStep.RECORD_STEP_LOGGED_OUT, ...byLu },
      { step: RecordStep.RECORD_STEP_LOGGED_IN, ...byLu },
      { step: RecordStep.RECORD_STEP_WRONG_CODE, ...byLu },
      { step: RecordStep.RECORD_STEP_TOOK_ACCESS, ...byLu },
      { step: RecordStep.RECORD_STEP_INVITED, ...byOwner },
    ]);
  });

  test('comes in pages, and cannot be changed or emptied', async () => {
    await equipe.database.query(
      "INSERT INTO record (step, client_address) SELECT 1, '' FROM generate_series(1, 60)",
    );
    const { rows } = await equipe.database.query<{ all: number }>(
      'SELECT count(*)::int AS all FROM record',
    );
    let [after, seen] = ['', 0];
    do {
      const page = await equipe.listRecord({ staffId: owner.memberId, after });
      seen += page.entries.length;
      after = page.next;
    } while (after);
    expect(seen).toBe(rows[0]?.all);

    for (const change of [
      "UPDATE record SET client_address = ''",
      'DELETE FROM record',
      'TRUNCATE record',
    ]) {
      await expect(equipe.database.query(change)).rejects.toThrow('written once');
    }
  });
});

test('neither the database nor Redis shows a secret', async () => {
  const lu = await equipe.invited(owner, ROLE_MODERATOR);
  const token = await invite(owner, ROLE_MODERATOR);
  await logIn(lu, { password: 'wrong' });

  const { rows } = await equipe.database.query<{ row: string }>(
    `SELECT members::text AS row FROM members UNION ALL SELECT sessions::text FROM sessions
     UNION ALL SELECT access_links::text FROM access_links`,
  );
  const stored = rows.map(({ row }) => row).join('\n');
  for (const secret of [lu.session, token]) {
    expect(stored).not.toContain(secret);
    expect(stored).not.toContain(Buffer.from(secret).toString('hex'));
  }
  expect(stored).not.toContain(PASSWORD);
  expect(stored).not.toContain(lu.phone.toString('hex'));

  const keys = await equipe.redis.exec(['redis-cli', '--scan']);
  expect(keys.output).toContain('staff:attempts-from-one-place:');
  expect(keys.output).not.toContain('example.com');
});

/** Invites someone new and gives back the secret of their link. */
async function invite(by: Someone, role: Role): Promise<string> {
  await equipe.emails();
  await equipe.invite({
    staffId: by.memberId,
    email: equipe.newEmail(),
    role,
    clientAddress: HERE,
  });
  return tokenIn((await equipe.emails())[0]);
}

async function take(token: string, phone: Buffer, password = PASSWORD) {
  const code = codeOf(phone, stepAt(Date.now()));
  const request = { token, name: 'Lu', password, code, clientAddress: HERE };
  return (await equipe.takeAccess(request)).outcome?.value;
}

async function sessionsOf({ memberId }: Someone): Promise<number> {
  const { rowCount } = await equipe.database.query('SELECT FROM sessions WHERE member_id = $1', [
    memberId,
  ]);
  return rowCount ?? 0;
}

function logIn(who: Someone, attempt: Partial<LogInRequest>): Promise<LogInResponse> {
  return equipe.logIn({
    email: who.email,
    password: PASSWORD,
    code: '',
    clientAddress: HERE,
    ...attempt,
  });
}
