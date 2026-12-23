'use server';

import { type Language, languages } from '@orkult/contracts/account-rules';
import { getAccount } from '@/features/account/session.ts';
import { accounts } from '@/server/accounts.ts';
import { keepLanguage } from './language-cookie.ts';

/** Changes the site and, for someone signed in, the e-mails too. */
export async function changeLanguage(language: Language): Promise<void> {
  // Anyone can call this with any value.
  if (!languages.includes(language)) return;
  await keepLanguage(language);
  const account = await getAccount();
  if (account) await accounts().setLanguage({ userId: account.userId, language });
}
