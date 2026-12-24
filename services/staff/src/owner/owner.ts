import { RecordStep, Role } from '@orkult/contracts/staff';
import { trustOurAuthority } from '@orkult/identity';
import { inTransaction, readSettings, storeUrl } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import { z } from 'zod';
import { giveNewAccess } from '../access/access-link.js';
import { Sealed } from '../codes/sealed.js';
import { PRINTED_LINK_MS } from '../lifecycle/lifetimes.js';
import { record } from '../record/record.service.js';

/**
 * What both commands of the owner do: finds or makes the owner, ends the access there was and
 * prints the link of a new one. Only whoever runs the server sees it: no call gives it out.
 */
export async function printAccess(
  step: RecordStep.RECORD_STEP_CREATED_OWNER | RecordStep.RECORD_STEP_RECOVERED_OWNER,
  owner: (transaction: PoolClient) => Promise<{ id: string; email: string }>,
): Promise<void> {
  trustOurAuthority();
  const { DATABASE_URL, PANEL_URL } = readSettings({
    DATABASE_URL: storeUrl(/^postgres(ql)?$/),
    PANEL_URL: z.url({ protocol: /^https?$/ }),
  });
  const sealed = new Sealed();
  const pool = new Pool({ connectionString: DATABASE_URL });
  try {
    const { email, token } = await inTransaction(pool, async (transaction) => {
      const { id, email } = await owner(transaction);
      const { token } = await giveNewAccess(transaction, sealed, id, PRINTED_LINK_MS);
      await record(transaction, { step, aboutId: id });
      return { email, token };
    });
    const link = new URL('/access', PANEL_URL);
    link.searchParams.set('t', token);
    console.log(`Open this link within an hour to choose the password of ${email}:\n\n${link}\n`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

export async function newOwner(transaction: PoolClient, email: string) {
  const { rowCount } = await transaction.query(
    'SELECT FROM members WHERE role = $1 AND removed_at IS NULL',
    [Role.ROLE_OWNER],
  );
  if (rowCount)
    throw new Error('There already is an owner. To give back their access: recover-owner');
  const { rows } = await transaction.query<{ id: string; email: string }>(
    `INSERT INTO members (email, role) VALUES ($1, $2)
     ON CONFLICT DO NOTHING RETURNING id, email`,
    [email, Role.ROLE_OWNER],
  );
  if (!rows[0]) throw new Error(`${email} already is of the staff`);
  return rows[0];
}

export async function currentOwner(transaction: PoolClient) {
  const { rows } = await transaction.query<{ id: string; email: string }>(
    'SELECT id, email FROM members WHERE role = $1 AND removed_at IS NULL FOR UPDATE',
    [Role.ROLE_OWNER],
  );
  if (!rows[0]) throw new Error('There is no owner yet: create-owner makes one');
  return rows[0];
}
