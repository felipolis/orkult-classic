import type { Account } from '@orkult/contracts/accounts';

export type AccountRow = Omit<Account, 'pendingContactEmail'> & {
  pendingContactEmail: string | null;
};

/** An account as the other services know it, from the table users. */
export const SELECT_ACCOUNT = `
  users.id::text AS "userId", users.email, users.language,
  users.safety_filter AS "safetyFilter",
  coalesce(users.contact_email, users.email) AS "contactEmail",
  (SELECT contact_changes.email FROM contact_changes
   WHERE contact_changes.user_id = users.id) AS "pendingContactEmail"`;

export function accountOf(row: AccountRow | undefined): Account | undefined {
  return row && { ...row, pendingContactEmail: row.pendingContactEmail ?? undefined };
}
