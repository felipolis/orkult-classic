import 'server-only';
import type { Card } from '@orkult/contracts/profiles';
import type { Scrap } from '@orkult/contracts/scraps';
import { cardsOf } from '../people/person.ts';

/** A scrap as the page shows it: with who wrote it. */
export type ScrapView = {
  id: string;
  ownerId: string;
  rootId: string;
  /** Made safe by Recados: only its own tags, links and players are left. */
  html: string;
  sentAt: number;
  inConversation: boolean;
  deletable: boolean;
  author: Card;
};

/** Scraps whose author has no profile any more are left out: they are being erased. */
export async function viewsOf(scraps: Scrap[]): Promise<ScrapView[]> {
  const cards = new Map(
    (await cardsOf([...new Set(scraps.map(({ authorId }) => authorId))])).map((card) => [
      card.userId,
      card,
    ]),
  );
  return scraps.flatMap((scrap) => {
    const card = cards.get(scrap.authorId);
    if (!card) return [];
    return [
      {
        id: scrap.id,
        ownerId: scrap.ownerId,
        rootId: scrap.rootId,
        html: scrap.html,
        sentAt: scrap.sentAt,
        inConversation: scrap.inConversation,
        deletable: scrap.deletable,
        author: card,
      },
    ];
  });
}
