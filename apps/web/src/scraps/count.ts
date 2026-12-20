import 'server-only';
import { scraps } from '../server/scraps.ts';

/**
 * The number of scraps on a page as this viewer sees it, so nobody learns they are ignored.
 * Without an answer from Recados the page still shows, without that number.
 */
export async function countScraps(ownerId: string, viewerId: string): Promise<number | undefined> {
  try {
    const { total } = await scraps().countScraps({ ownerId, viewerId });
    return total;
  } catch {
    return undefined;
  }
}
