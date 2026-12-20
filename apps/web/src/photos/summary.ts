import 'server-only';
import type { GetSummaryResponse } from '@orkult/contracts/media';
import { media } from '../server/media.ts';

/**
 * Someone's photos and videos as this viewer may see them: the counters and the newest ones.
 * Without an answer from Mídia the page still shows, without them.
 */
export async function mediaSummaryOf(
  ownerId: string,
  viewerId: string,
): Promise<GetSummaryResponse | undefined> {
  try {
    return await media().getSummary({ ownerId, viewerId });
  } catch {
    return undefined;
  }
}
