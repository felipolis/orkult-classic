import { randomUUID } from 'node:crypto';
import { AccountEmailRequested } from '@orkult/contracts/accounts-events';
import { announce } from '@orkult/service-kit';
import type { PoolClient } from 'pg';

/** Asks Notificações for an e-mail. It goes out once the transaction is complete. */
export async function requestEmail(
  transaction: PoolClient,
  email: AccountEmailRequested,
): Promise<void> {
  await announce(transaction, {
    topic: 'accounts.emails',
    // The order between two e-mails does not matter, and an address should not be a key.
    key: randomUUID(),
    payload: AccountEmailRequested.encode(email).finish(),
  });
}
