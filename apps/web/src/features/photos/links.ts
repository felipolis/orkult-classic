/** "Fotos" of someone, or one's own; "fotos comigo" is the second tab. */
export function photosLink(uid?: string, tab?: 'of'): string {
  const query = new URLSearchParams();
  if (uid) query.set('uid', uid);
  if (tab) query.set('tab', tab);
  const text = query.toString();
  return text ? `/photos?${text}` : '/photos';
}

/** An album; with the key of a shared link, for someone who may not be signed in. */
export function albumLink(albumId: string, key?: string, page = 1): string {
  const query = new URLSearchParams({ aid: albumId });
  if (key) query.set('k', key);
  if (page > 1) query.set('page', String(page));
  return `/album?${query}`;
}

export function photoLink(photoId: string, key?: string): string {
  return key ? `/photo?pid=${photoId}&k=${encodeURIComponent(key)}` : `/photo?pid=${photoId}`;
}

/** The photo with the comments written before one of them. */
export function olderCommentsLink(photoId: string, before: string, key?: string): string {
  return `${photoLink(photoId, key)}&before=${before}`;
}

export const newAlbumLink = '/photos?create=1';
export const editAlbumLink = (albumId: string) => `/album/edit?aid=${albumId}`;
/** "editar todas as fotos": the captions of a page of the album, and its cover. */
export const editPhotosLink = (albumId: string, page = 1) =>
  `/album/photos?aid=${albumId}${page > 1 ? `&page=${page}` : ''}`;
export const reorderPhotosLink = (albumId: string) => `/album/reorder?aid=${albumId}`;
export const shareAlbumLink = (albumId: string) => `/album/share?aid=${albumId}`;
