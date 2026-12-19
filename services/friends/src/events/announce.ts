import { FriendsEvent } from '@orkult/contracts/friends-events';
import { announce } from '@orkult/service-kit';
import type { PoolClient } from 'pg';

/**
 * The key of what happens to two people together, the same whoever acted, so "friends" and "not
 * friends any more" reach every reader in the order they happened.
 */
export function pairKey(a: string, b: string): string {
  return BigInt(a) < BigInt(b) ? `${a}:${b}` : `${b}:${a}`;
}

/** Tells the other services, in the same transaction that makes it true. */
export async function announceFriends(
  transaction: PoolClient,
  key: string,
  event: NonNullable<FriendsEvent['event']>,
): Promise<void> {
  await announce(transaction, {
    topic: 'friends',
    key,
    payload: FriendsEvent.encode({ event }).finish(),
  });
}
