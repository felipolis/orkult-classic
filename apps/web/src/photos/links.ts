/** "Fotos" of someone, or one's own; "fotos comigo" is the second tab. */
export function photosLink(uid?: string, tab?: 'of'): string {
  const query = new URLSearchParams();
  if (uid) query.set('uid', uid);
  if (tab) query.set('tab', tab);
  const text = query.toString();
  return text ? `/photos?${text}` : '/photos';
}

/** An album; with the key of a shared link, for someone who may not be signed in. */
export function albumLink(albumId: string, key?: string): string {
  return key ? `/album?aid=${albumId}&k=${encodeURIComponent(key)}` : `/album?aid=${albumId}`;
}

export function photoLink(photoId: string, key?: string): string {
  return key ? `/photo?pid=${photoId}&k=${encodeURIComponent(key)}` : `/photo?pid=${photoId}`;
}

export const newAlbumLink = '/photos?create=1';
export const editAlbumLink = (albumId: string) => `/album/edit?aid=${albumId}`;
export const shareAlbumLink = (albumId: string) => `/album/share?aid=${albumId}`;
