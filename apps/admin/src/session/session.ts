import 'server-only';
import type { Member, OpenedSession } from '@orkult/contracts/staff';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { loginLink } from '../panel/links.ts';
import { clientAddress } from '../server/client-address.ts';
import { staffService } from '../server/services.ts';
import { readSettings } from '../server/settings.ts';

/**
 * Over HTTPS the name starts with "__Host-": the browser then takes the cookie only from this
 * very address, never from the site or another address beside it.
 */
function cookie() {
  const secure = readSettings().PANEL_URL.startsWith('https:');
  return { name: secure ? '__Host-staff-session' : 'staff-session', secure };
}

/** Who of the staff is signed in, asked to Equipe once per page. */
export const getStaff = cache(async (): Promise<Member | undefined> => {
  const token = (await cookies()).get(cookie().name)?.value;
  return token ? (await staffService().getSession({ token })).member : undefined;
});

/** The same, sending anyone else to the page to come in. */
export async function requireStaff(): Promise<Member> {
  return (await getStaff()) ?? redirect(loginLink());
}

/** Without a date, so it goes away with the browser; Equipe ends it sooner, left alone. */
export async function keepSession({ token }: OpenedSession): Promise<void> {
  const { name, secure } = cookie();
  (await cookies()).set(name, token, { httpOnly: true, secure, sameSite: 'strict', path: '/' });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const { name, secure } = cookie();
  const token = jar.get(name)?.value;
  if (token) await staffService().logOut({ token, clientAddress: await clientAddress() });
  // A "__Host-" cookie is only taken away as it was set.
  jar.delete({ name, secure, path: '/' });
}
