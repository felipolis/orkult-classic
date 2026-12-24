import { connectTo } from '@orkult/contracts/calls';
import { type HealthServer, HealthService } from '@orkult/contracts/health';
import { Role, type StaffServer, StaffService } from '@orkult/contracts/staff';
import { StaffEmailRequested } from '@orkult/contracts/staff-events';
import { inTransaction, runService } from '@orkult/service-kit';
import { freePort, startContainer, startPostgres, watchOutbox } from '@orkult/test-kit';
import { giveNewAccess } from '../../src/access/access-link.js';
import { fromBase32 } from '../../src/codes/base32.js';
import { Sealed } from '../../src/codes/sealed.js';
import { codeOf, stepAt } from '../../src/codes/totp.js';
import { Cleaner } from '../../src/lifecycle/cleaner.js';
import { PRINTED_LINK_MS } from '../../src/lifecycle/lifetimes.js';
import { newOwner } from '../../src/owner/owner.js';
import { StaffModule } from '../../src/staff.module.js';

const REDIS_PORT = 6379;
const DEADLINE_MS = 20_000;

export const PASSWORD = 'quintal com jabuticabeira';
export const HERE = '203.0.113.7';

/** Someone of the staff who has come in, with their phone in hand. */
export type Someone = {
  memberId: string;
  email: string;
  session: string;
  /** What the app on the phone holds. */
  phone: Buffer;
};

/** The real service, with a Postgres and a Redis of its own. */
export async function startStaff() {
  const [postgres, redis] = await Promise.all([
    startPostgres(),
    startContainer('redis:8.12.2-alpine', [REDIS_PORT]),
  ]);
  const database = postgres.pool;
  process.env.DATABASE_URL = postgres.url;
  process.env.REDIS_URL = `redis://127.0.0.1:${redis.getMappedPort(REDIS_PORT)}`;
  process.env.STAFF_SECRETS_KEY = Buffer.alloc(32, 'test').toString('base64');
  process.env.GRPC_ADDRESS = `127.0.0.1:${await freePort()}`;

  const outbox = await watchOutbox(database);
  const service = await runService(StaffModule, [StaffService]);
  const address = process.env.GRPC_ADDRESS;
  const staff = connectTo<StaffServer>(StaffService, address, DEADLINE_MS);
  const health = connectTo<HealthServer>(HealthService, address, DEADLINE_MS);
  let lastPerson = 0;

  const emails = async () =>
    (await outbox())
      .filter(({ topic }) => topic === 'staff.emails')
      .map(({ payload }) => StaffEmailRequested.decode(payload));

  /** Opens a link as the person would: chooses a password and connects a phone. */
  async function takeLink(token: string, name = 'Lu'): Promise<Someone> {
    const { access } = await staff.calls.getAccess({ token });
    if (!access) throw new Error('This link no longer works');
    const phone = fromBase32(access.codeKey);
    const { outcome } = await staff.calls.takeAccess({
      token,
      name,
      password: PASSWORD,
      code: codeOf(phone, stepAt(Date.now())),
      clientAddress: HERE,
    });
    if (outcome?.$case !== 'session') throw new Error(`Refused: ${outcome?.value}`);
    const session = outcome.value.token;
    const { member } = await staff.calls.getSession({ token: session });
    return { memberId: member?.memberId ?? '', email: access.email, session, phone };
  }

  const newEmail = () => `someone-${++lastPerson}@example.com`;

  return {
    postgres,
    redis,
    database,
    ...staff.calls,
    checkHealth: health.calls.check,
    clean: () => service.get(Cleaner).clean(),
    emails,
    takeLink,
    newEmail,

    /** What "create-owner" does, without printing. */
    async owner(): Promise<Someone> {
      const token = await inTransaction(database, async (transaction) => {
        const { id } = await newOwner(transaction, newEmail());
        return (await giveNewAccess(transaction, new Sealed(), id, PRINTED_LINK_MS)).token;
      });
      return takeLink(token, 'Dona');
    },

    /** Invites someone and opens their link. */
    async invited(by: Someone, role: Role, name = 'Lu'): Promise<Someone> {
      const email = newEmail();
      await emails();
      await staff.calls.invite({ staffId: by.memberId, email, role, clientAddress: HERE });
      return takeLink(tokenIn((await emails())[0]), name);
    },

    /** The code this phone shows for the first time: the ones used before are forgotten. */
    async freshCode({ memberId, phone }: Someone): Promise<string> {
      await database.query('UPDATE members SET last_code_step = 0 WHERE id = $1', [memberId]);
      return codeOf(phone, stepAt(Date.now()));
    },

    async stop() {
      staff.close();
      health.close();
      await service.close();
      await Promise.all([postgres.stop(), redis.stop()]);
    },
  };
}

export type TestStaff = Awaited<ReturnType<typeof startStaff>>;

/** The secret inside the link of an e-mail. */
export function tokenIn(email: StaffEmailRequested | undefined): string {
  if (email?.email?.$case === 'staffInvited' || email?.email?.$case === 'staffAccessRenewed') {
    return email.email.value.token;
  }
  throw new Error('This e-mail has no link');
}
