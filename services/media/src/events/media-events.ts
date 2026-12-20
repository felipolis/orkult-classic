import { MediaEvent } from '@orkult/contracts/media-events';
import { announce } from '@orkult/service-kit';
import type { PoolClient } from 'pg';

/** On topic "media", keyed by the owner of what changed, in the transaction that changed it. */
export async function tell(
  transaction: PoolClient,
  ownerId: string,
  event: NonNullable<MediaEvent['event']>,
): Promise<void> {
  await announce(transaction, {
    topic: 'media',
    key: ownerId,
    payload: MediaEvent.encode({ event }).finish(),
  });
}
