import 'server-only';
import { type Album, AlbumKind } from '@orkult/contracts/media';
import { getTranslations } from 'next-intl/server';

/**
 * The album of scraps and the album of an event have the site's title, in the reader's
 * language; the others, their own.
 */
export async function albumTitleOf(album: Pick<Album, 'kind' | 'title'>): Promise<string> {
  const t = await getTranslations('Photos');
  switch (album.kind) {
    case AlbumKind.ALBUM_KIND_SCRAPS:
      return t('scrapsAlbum');
    case AlbumKind.ALBUM_KIND_EVENT:
      return t('eventAlbum');
    default:
      return album.title;
  }
}

/** Only an album of one's own is edited: the album of scraps keeps its title and audience. */
export function editable(album: Pick<Album, 'kind'>): boolean {
  return album.kind === AlbumKind.ALBUM_KIND_OWN;
}
