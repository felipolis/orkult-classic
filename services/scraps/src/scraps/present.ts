import type { Scrap } from '@orkult/contracts/scraps';
import { render } from '@orkult/formatting';
import { sentAt } from './ids.js';
import type { ScrapRow } from './scrap-row.js';

/** The scrap as the one asking sees it. */
export function present(row: ScrapRow, viewerId: string, inConversation: boolean): Scrap {
  return {
    id: row.scrapId,
    ownerId: row.ownerId,
    authorId: row.authorId,
    html: render(row.text, row.rich),
    sentAt: sentAt(row.scrapId),
    rootId: row.rootId,
    inConversation,
    deletable: viewerId === row.ownerId || viewerId === row.authorId,
    ...(row.photoId ? { photoId: row.photoId } : {}),
  };
}
