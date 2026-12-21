import { readSettings } from '@orkult/service-kit';
import { Pool } from 'pg';
import { z } from 'zod';

/**
 * Makes an account one of the staff, who see the moderation panel. A command run by whoever
 * runs Orkult, never a call: no page or service can hand out the panel.
 *
 *   pnpm --filter @orkult/accounts grant-staff someone@example.com
 */
const { DATABASE_URL } = readSettings({ DATABASE_URL: z.string().min(1) });
const email = z.email().parse(process.argv[2]?.trim().toLowerCase());

const pool = new Pool({ connectionString: DATABASE_URL });
try {
  const { rowCount } = await pool.query('UPDATE users SET staff = true WHERE email = $1', [email]);
  if (!rowCount) throw new Error(`No account has the e-mail ${email}`);
  console.log(`${email} is now one of the staff.`);
} finally {
  await pool.end();
}
