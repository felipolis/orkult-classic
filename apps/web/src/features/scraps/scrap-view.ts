import 'server-only';
import type { Photo } from '@orkult/contracts/media';
import type { Card } from '@orkult/contracts/profiles';
import type { Scrap } from '@orkult/contracts/scraps';
import { hidesUnsafe } from '@/features/moderation/safety-filter.ts';
import { cardsOf } from '@/features/people/person.ts';
import { media } from '@/server/media.ts';

/** The photo of "adicionar foto": its large size, hidden by the safety filter, or still being made. */
export type ScrapPhoto =
  | { ready: true; hidden: false; large: string; width: number; height: number }
  | { ready: true; hidden: true }
  | { ready: false };

/** A scrap as the page shows it: with who wrote it, and its photo. */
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
  photo?: ScrapPhoto;
};

/** Scraps whose author has no profile any more are left out: they are being erased. */
export async function viewsOf(scraps: Scrap[], viewerId: string): Promise<ScrapView[]> {
  const [cardList, photos] = await Promise.all([
    cardsOf([...new Set(scraps.map(({ authorId }) => authorId))]),
    photosOf(scraps, viewerId),
  ]);
  const cards = new Map(cardList.map((card) => [card.userId, card]));
  return scraps.flatMap((scrap) => {
    const card = cards.get(scrap.authorId);
    if (!card) return [];
    const photo = scrap.photoId ? photos.get(scrap.photoId) : undefined;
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
        ...(photo ? { photo } : {}),
      },
    ];
  });
}

/**
 * The photos the scraps name, as Mídia lets this viewer see them. Without an answer from Mídia
 * the scraps still show, without their photos.
 */
async function photosOf(scraps: Scrap[], viewerId: string): Promise<Map<string, ScrapPhoto>> {
  const named = scraps.flatMap(({ photoId, authorId }) => (photoId ? [{ photoId, authorId }] : []));
  if (named.length === 0) return new Map();
  let found: Photo[];
  try {
    ({ photos: found } = await media().getScrapPhotos({ viewerId, photos: named }));
  } catch {
    return new Map();
  }
  return new Map(
    await Promise.all(
      found.map(async (photo): Promise<[string, ScrapPhoto]> => {
        if (!photo.files) return [photo.id, { ready: false }];
        if (await hidesUnsafe(photo.unsafe, photo.ownerId)) {
          return [photo.id, { ready: true, hidden: true }];
        }
        const { large } = photo.files;
        return [
          photo.id,
          { ready: true, hidden: false, large, width: photo.width, height: photo.height },
        ];
      }),
    ),
  );
}
