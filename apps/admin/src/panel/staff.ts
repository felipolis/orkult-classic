import 'server-only';
import { SESSION_COOKIE } from '@orkult/contracts/account-rules';
import type { Account } from '@orkult/contracts/accounts';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { accounts } from '../server/services.ts';
import { readSettings } from '../server/settings.ts';

/**
 * Who of the staff is signed in, from the session of the site. Signed out, the door of the site;
 * signed in but not of the staff, a page that does not exist, so nobody learns there is one.
 */
export const requireStaff = cache(async (): Promise<Account> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const account = token ? (await accounts().getSession({ token })).account : undefined;
  if (!account) redirect(readSettings().SITE_URL);
  if (!account.staff) notFound();
  return account;
});
