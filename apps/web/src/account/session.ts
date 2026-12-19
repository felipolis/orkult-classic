import 'server-only';
import { SESSION_COOKIE } from '@orkult/contracts/account-rules';
import type { Account, OpenedSession } from '@orkult/contracts/accounts';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { accounts } from '../server/accounts.ts';
import { readSettings } from '../server/settings.ts';

/** Who is signed in. Asked to Contas once per page, however many parts of it need to know. */
export const getAccount = cache(async (): Promise<Account | undefined> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? (await accounts().getSession({ token })).account : undefined;
});

/** Only the browser holds the token, and no script in the page can read it. */
export async function keepSession(session: OpenedSession, remember: boolean): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    secure: readSettings().SITE_URL.startsWith('https:'),
    sameSite: 'lax',
    // Without a date, it goes away with the browser.
    expires: remember ? session.expiresAt : undefined,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await accounts().logOut({ token });
  jar.delete(SESSION_COOKIE);
}
