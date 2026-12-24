import { fileURLToPath } from 'node:url';
import { connectTo } from '@orkult/contracts/calls';
import { type Role, type StaffServer, StaffService } from '@orkult/contracts/staff';
import { readIdentity, trustOurAuthority } from '@orkult/identity';
import { giveNewAccess } from '@orkult/staff/access-link';
import { fromBase32 } from '@orkult/staff/base32';
import { Sealed } from '@orkult/staff/sealed';
import { codeOf, stepAt } from '@orkult/staff/totp';
import { Pool, type PoolClient } from 'pg';

// The staff's accounts of this computer only: they come from here, with the database and the
// key of Equipe's .env.development. Anywhere else the owner is made by the command of Equipe,
// and everybody else is invited from the panel.
process.loadEnvFile(new URL('../../../services/staff/.env.development', import.meta.url));
trustOurAuthority();

/** Equipe only takes calls from the panel. */
const PANEL = fileURLToPath(new URL('../../../infra/local/identities/admin', import.meta.url));

export const STAFF_PASSWORD = 'quintal com jabuticabeira';
const LINK_MS = 60_000;

export type SampleStaff = { memberId: string; email: string };

/** Someone of the staff with this role, who then opens their link as anyone would. */
export async function staffMember(email: string, name: string, role: Role): Promise<SampleStaff> {
  const link = await onDatabase(async (client) => {
    const known = await client.query<{ id: string }>(
      'SELECT id FROM members WHERE email = $1 AND removed_at IS NULL',
      [email],
    );
    if (known.rows[0]) return { memberId: known.rows[0].id };
    const { rows } = await client.query<{ id: string }>(
      'INSERT INTO members (email, role) VALUES ($1, $2) RETURNING id',
      [email, role],
    );
    const memberId = rows[0]?.id ?? '';
    const { token } = await giveNewAccess(client, new Sealed(), memberId, LINK_MS);
    return { memberId, token };
  });
  if (link.token) await takeAccess(link.token, name);
  return { memberId: link.memberId, email };
}

/** Ends the access of whoever a test made one of the staff. */
export async function removeStaff({ memberId }: SampleStaff): Promise<void> {
  await onDatabase(async (client) => {
    await client.query('DELETE FROM sessions WHERE member_id = $1', [memberId]);
    await client.query(
      `UPDATE members SET removed_at = now(), password_hash = NULL, code_key = NULL
       WHERE id = $1 AND removed_at IS NULL`,
      [memberId],
    );
  });
}

/** What the phone of this person would show now. */
export async function phoneCode(email: string): Promise<string | undefined> {
  return onDatabase(async (client) => {
    const { rows } = await client.query<{ id: string; codeKey: Buffer }>(
      `SELECT id, code_key AS "codeKey" FROM members
       WHERE email = $1 AND removed_at IS NULL AND code_key IS NOT NULL`,
      [email],
    );
    const member = rows[0];
    return member && codeOf(new Sealed().open(member.codeKey, member.id), stepAt(Date.now()));
  });
}

async function takeAccess(token: string, name: string): Promise<void> {
  const staff = connectTo<StaffServer>(StaffService, 'localhost:4728', 5_000, readIdentity(PANEL));
  try {
    const { access } = await staff.calls.getAccess({ token });
    // One step behind, so the code of now is still there for whoever comes in right after.
    const code = codeOf(fromBase32(access?.codeKey ?? ''), stepAt(Date.now()) - 1);
    const { outcome } = await staff.calls.takeAccess({
      token,
      name,
      password: STAFF_PASSWORD,
      code,
      clientAddress: '',
    });
    if (outcome?.$case !== 'session') throw new Error(`${name} could not take the access`);
    await staff.calls.logOut({ token: outcome.value.token, clientAddress: '' });
  } finally {
    staff.close();
  }
}

async function onDatabase<Result>(work: (client: PoolClient) => Promise<Result>): Promise<Result> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const client = await pool.connect();
    try {
      return await work(client);
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}
