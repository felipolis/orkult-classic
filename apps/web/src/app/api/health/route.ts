import { connection } from 'next/server';
import { isAccountsHealthy } from '../../../server/accounts.ts';

/** Goes all the way to the database and back, so a good answer means the whole path works. */
export async function GET(): Promise<Response> {
  await connection();
  const healthy = await isAccountsHealthy();
  return Response.json({ status: healthy ? 'ok' : 'unavailable' }, { status: healthy ? 200 : 503 });
}
