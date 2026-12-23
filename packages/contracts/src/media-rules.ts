/** Rules about albums, photos and videos that the site and Mídia check alike. */

/** "10 MB por foto" (speakbindas.com/orkut, 03/2009) [reported]. */
export const MAX_ALBUM_PHOTO_BYTES = 10 * 1024 * 1024;
/** What the browser may send; the worker checks the bytes again. */
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/gif'] as const;
/** Photos have no limit since jun/2008 ("as many as you like"); only how fast they come [inferred]. */
export const UPLOADS_PER_HOUR = 200;
/** "Number of photos you can select to upload" was a count left; 85 with some fifteen chosen: so 100. */
export const PHOTOS_AT_ONCE = 100;

/** "showing 1-12 of 46", on an album of 2008. */
export const PHOTOS_PER_PAGE = 12;

/** Against robots: albums one person may have, and comments they leave in a minute [inferred]. */
export const MAX_ALBUMS = 500;
export const COMMENTS_PER_MINUTE = 10;

/** The lengths of the album form [inferred: the 2008 form shows the fields, not their limits]. */
export const MAX_ALBUM_TITLE_LENGTH = 100;
export const MAX_ALBUM_DESCRIPTION_LENGTH = 500;
export const MAX_CAPTION_LENGTH = 300;
/** The same limit as a scrap [inferred]. */
export const MAX_PHOTO_COMMENT_LENGTH = 1_024;
/** Friends chosen for one album, one by one or through their groups [inferred]. */
export const MAX_CHOSEN = 1_000;

/** "compartilhar álbum" by e-mail [inferred]: addresses in one go, and in one day. */
export const MAX_SHARE_ADDRESSES = 20;
export const SHARES_PER_DAY = 100;
export const MAX_SHARE_MESSAGE_LENGTH = 1_000;

/** Favorite videos [inferred: the limit of 2008 is not known]. */
export const MAX_VIDEOS = 100;
export const MAX_VIDEO_TITLE_LENGTH = 100;
export const MAX_VIDEO_DESCRIPTION_LENGTH = 500;

/** On the home: the latest comments on one's photos (Help 93142, jun/2008). */
export const LATEST_COMMENTS = 5;

/** On the profile: "8 fotos e 4 vídeos mais recentes" (Help 91923, jun/2008). */
export const RECENT_PHOTOS = 8;
export const RECENT_VIDEOS = 4;
