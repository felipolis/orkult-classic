'use server';

import {
  AlbumAudience,
  AlbumDenial,
  AlbumKind,
  CommentDenial,
  ShareDenial,
  TagDenial,
  UploadDenial,
} from '@orkult/contracts/media';
import { PHOTOS_PER_PAGE } from '@orkult/contracts/media-rules';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requirePerson } from '@/features/people/person.ts';
import { read, readAll } from '@/lib/read-form.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { media } from '@/server/media.ts';
import { albumLink, photoLink, photosLink, shareAlbumLink } from './links.ts';

// Who creates, sends, edits, comments or tags is always whoever is signed in, never someone the
// form names. A forged id reads as the strictest denial.

export type AlbumFormState = {
  error?: 'noTitle' | 'tooLong' | 'nobodyChosen' | 'noProfile' | 'tooMany';
};

const AUDIENCES: Record<string, AlbumAudience> = {
  everyone: AlbumAudience.ALBUM_AUDIENCE_EVERYONE,
  friends: AlbumAudience.ALBUM_AUDIENCE_FRIENDS,
  chosen: AlbumAudience.ALBUM_AUDIENCE_CHOSEN,
};

const ALBUM_ERRORS: Record<AlbumDenial, AlbumFormState['error']> = {
  [AlbumDenial.ALBUM_DENIAL_UNSPECIFIED]: 'noProfile',
  [AlbumDenial.ALBUM_DENIAL_NO_TITLE]: 'noTitle',
  [AlbumDenial.ALBUM_DENIAL_TOO_LONG]: 'tooLong',
  [AlbumDenial.ALBUM_DENIAL_NOBODY_CHOSEN]: 'nobodyChosen',
  [AlbumDenial.ALBUM_DENIAL_NO_PROFILE]: 'noProfile',
  [AlbumDenial.ALBUM_DENIAL_TOO_MANY]: 'tooMany',
  [AlbumDenial.UNRECOGNIZED]: 'noProfile',
};

/** "Criar novo álbum" or "Editar álbum": the album's page after, ready for its photos. */
export async function saveAlbum(_: AlbumFormState, form: FormData): Promise<AlbumFormState> {
  const { account } = await requirePerson();
  const albumId = read(form, 'aid');
  const draft = {
    title: read(form, 'title'),
    description: read(form, 'description'),
    audience: AUDIENCES[read(form, 'audience')] ?? AlbumAudience.ALBUM_AUDIENCE_FRIENDS,
    chosenIds: readAll(form, 'friend'),
    chosenGroupIds: readAll(form, 'group'),
  };
  const ownerId = account.userId;
  const { outcome } = albumId
    ? await unlessInvalid(media().updateAlbum({ ownerId, albumId, draft }), { outcome: undefined })
    : await unlessInvalid(media().createAlbum({ ownerId, draft }), { outcome: undefined });
  if (!outcome || outcome.$case === 'denial') {
    return { error: outcome ? ALBUM_ERRORS[outcome.value] : 'noProfile' };
  }
  redirect(albumLink(outcome.value.id));
}

export async function deleteAlbum(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    media().deleteAlbum({ ownerId: account.userId, albumId: read(form, 'aid') }),
    undefined,
  );
  redirect(photosLink());
}

export type UploadError = 'tooBig' | 'notAPhoto' | 'tooMany' | 'noAlbum';

const UPLOAD_ERRORS: Record<UploadDenial, UploadError> = {
  [UploadDenial.UPLOAD_DENIAL_UNSPECIFIED]: 'noAlbum',
  [UploadDenial.UPLOAD_DENIAL_TOO_BIG]: 'tooBig',
  [UploadDenial.UPLOAD_DENIAL_NOT_A_PHOTO]: 'notAPhoto',
  [UploadDenial.UPLOAD_DENIAL_TOO_MANY_THIS_HOUR]: 'tooMany',
  [UploadDenial.UPLOAD_DENIAL_NO_ALBUM]: 'noAlbum',
  [UploadDenial.UNRECOGNIZED]: 'noAlbum',
};

/**
 * An album of one's own, or one Mídia makes the first time: the album of scraps, or the album of
 * an event, to which its guests add.
 */
export type UploadInto = { albumId: string } | { scrapsAlbum: true } | { eventId: string };

/**
 * The first step of sending a photo: where the browser sends the file itself. The file goes
 * straight to the bucket, never through the site.
 */
export async function startUpload(
  into: UploadInto,
  contentType: string,
  size: number,
): Promise<{ photoId: string; address: string } | { error: UploadError }> {
  const { account } = await requirePerson();
  const { outcome } = await unlessInvalid(
    media().startUpload({
      ownerId: account.userId,
      into:
        'albumId' in into
          ? { $case: 'albumId', value: into.albumId }
          : 'eventId' in into
            ? { $case: 'eventId', value: into.eventId }
            : { $case: 'scrapsAlbum', value: true },
      contentType,
      size,
    }),
    { outcome: undefined },
  );
  if (!outcome) return { error: 'noAlbum' };
  if (outcome.$case === 'denial') return { error: UPLOAD_ERRORS[outcome.value] };
  return outcome.value;
}

/** The file is in the bucket: Mídia reads it and makes the photo. */
export async function finishUpload(photoId: string): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(media().finishUpload({ ownerId: account.userId, photoId }), undefined);
}

/** A page of the photos already sent in scraps, to choose one again. */
export type ScrapAlbumPage = {
  photos: { id: string; thumb: string; name: string }[];
  /** Of all pages. */
  total: number;
};

export async function scrapAlbumPage(page: number): Promise<ScrapAlbumPage> {
  const { account } = await requirePerson();
  const ownerId = account.userId;
  const { albums } = await media().listAlbums({ ownerId, viewerId: ownerId });
  const album = albums.find(({ kind }) => kind === AlbumKind.ALBUM_KIND_SCRAPS);
  if (!album) return { photos: [], total: 0 };
  const { photos, total } = await unlessInvalid(
    media().getAlbum({ albumId: album.id, viewerId: ownerId, page }),
    { photos: [], total: 0 },
  );
  return {
    // One still being made has nothing to show yet.
    photos: photos.flatMap(({ id, files, caption }) =>
      files ? [{ id, thumb: files.thumb, name: caption }] : [],
    ),
    total,
  };
}

/** "editar" on a photo: its caption, and whether it is the album's cover. */
export async function editPhoto(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const photoId = read(form, 'pid');
  await unlessInvalid(
    media().editPhoto({
      ownerId: account.userId,
      photoId,
      caption: read(form, 'caption'),
      cover: read(form, 'cover') === 'on',
    }),
    undefined,
  );
  redirect(photoLink(photoId));
}

/** "editar todas as fotos": the captions of one page of the album, and which photo is its cover. */
export async function editPhotos(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const cover = read(form, 'cover');
  // The page sends no more than it shows.
  const photoIds = readAll(form, 'pid').slice(0, PHOTOS_PER_PAGE);
  await Promise.all(
    photoIds.map((photoId) =>
      unlessInvalid(
        media().editPhoto({
          ownerId: account.userId,
          photoId,
          caption: read(form, `caption:${photoId}`),
          cover: photoId === cover,
        }),
        undefined,
      ),
    ),
  );
  redirect(albumLink(read(form, 'aid'), undefined, Number(read(form, 'page')) || 1));
}

/** A photo dropped in its new place, counted from 1: kept at once, with no button to save. */
export async function placePhoto(photoId: string, position: number): Promise<void> {
  const { account } = await requirePerson();
  await media().movePhoto({ ownerId: account.userId, photoId, position });
}

/** "mover para": the photo's place in its album, counted from 1. */
export async function movePhoto(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const photoId = read(form, 'pid');
  await unlessInvalid(
    media().movePhoto({ ownerId: account.userId, photoId, position: Number(read(form, 'to')) }),
    undefined,
  );
  redirect(albumLink(read(form, 'aid')));
}

export async function deletePhoto(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    media().deletePhoto({ ownerId: account.userId, photoId: read(form, 'pid') }),
    undefined,
  );
  redirect(albumLink(read(form, 'aid')));
}

export type CommentFormState = {
  error?: 'empty' | 'tooLong' | 'notAllowed' | 'tooFast';
  typed?: string;
};

const COMMENT_ERRORS: Record<CommentDenial, CommentFormState['error']> = {
  [CommentDenial.COMMENT_DENIAL_UNSPECIFIED]: 'notAllowed',
  [CommentDenial.COMMENT_DENIAL_EMPTY]: 'empty',
  [CommentDenial.COMMENT_DENIAL_TOO_LONG]: 'tooLong',
  [CommentDenial.COMMENT_DENIAL_NOT_ALLOWED]: 'notAllowed',
  [CommentDenial.COMMENT_DENIAL_TOO_FAST]: 'tooFast',
  [CommentDenial.UNRECOGNIZED]: 'notAllowed',
};

/** "postar comentário", under the photo. */
export async function commentPhoto(_: CommentFormState, form: FormData): Promise<CommentFormState> {
  const { account } = await requirePerson();
  const photoId = read(form, 'pid');
  const typed = read(form, 'text');
  const { outcome } = await unlessInvalid(
    media().commentPhoto({ authorId: account.userId, photoId, text: typed }),
    { outcome: undefined },
  );
  if (!outcome || outcome.$case === 'denial') {
    return { error: outcome ? COMMENT_ERRORS[outcome.value] : 'notAllowed', typed };
  }
  redirect(photoLink(photoId));
}

/** By its author or the photo's owner; Mídia ignores anyone else. */
export async function removeComment(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  const photoId = read(form, 'pid');
  await unlessInvalid(
    media().removeComment({ userId: account.userId, photoId, commentId: read(form, 'id') }),
    undefined,
  );
  redirect(photoLink(photoId));
}

export type TagError = 'notFriends' | 'alreadyTagged' | 'notAllowed' | 'turnedOff';

const TAG_ERRORS: Record<TagDenial, TagError> = {
  [TagDenial.TAG_DENIAL_UNSPECIFIED]: 'notAllowed',
  [TagDenial.TAG_DENIAL_NOT_FRIENDS]: 'notFriends',
  [TagDenial.TAG_DENIAL_ALREADY_TAGGED]: 'alreadyTagged',
  [TagDenial.TAG_DENIAL_NOT_ALLOWED]: 'notAllowed',
  [TagDenial.TAG_DENIAL_TURNED_OFF]: 'turnedOff',
  [TagDenial.UNRECOGNIZED]: 'notAllowed',
};

/** "adicionar marcação": the person, and the box drawn around them, in shares of the photo. */
export async function tagPhoto(
  photoId: string,
  personId: string,
  area: { x: number; y: number; width: number; height: number },
): Promise<{ error?: TagError }> {
  const { account } = await requirePerson();
  const answer = await unlessInvalid(
    media().tagPhoto({ taggerId: account.userId, photoId, personId, area }),
    { denial: TagDenial.TAG_DENIAL_NOT_ALLOWED },
  );
  return answer.denial === undefined ? {} : { error: TAG_ERRORS[answer.denial] };
}

/** "excluir marcação": by the person tagged, whoever tagged them, or the photo's owner. */
export async function removeTag(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    media().removeTag({
      userId: account.userId,
      photoId: read(form, 'pid'),
      personId: read(form, 'person'),
    }),
    undefined,
  );
  const back = read(form, 'back');
  redirect(back === 'of' ? photosLink(undefined, 'of') : photoLink(read(form, 'pid')));
}

export type ShareFormState = {
  error?: 'noAddress' | 'invalidAddress' | 'tooManyAddresses' | 'tooManyToday' | 'noAlbum';
  typed?: { addresses: string; message: string };
  done?: boolean;
};

const SHARE_ERRORS: Record<ShareDenial, ShareFormState['error']> = {
  [ShareDenial.SHARE_DENIAL_UNSPECIFIED]: 'noAlbum',
  [ShareDenial.SHARE_DENIAL_NO_ADDRESS]: 'noAddress',
  [ShareDenial.SHARE_DENIAL_INVALID_ADDRESS]: 'invalidAddress',
  [ShareDenial.SHARE_DENIAL_TOO_MANY_ADDRESSES]: 'tooManyAddresses',
  [ShareDenial.SHARE_DENIAL_TOO_MANY_TODAY]: 'tooManyToday',
  [ShareDenial.SHARE_DENIAL_NO_ALBUM]: 'noAlbum',
  [ShareDenial.UNRECOGNIZED]: 'noAlbum',
};

/** "Convidar pessoas": a link of its own to each address, sent by e-mail with the message. */
export async function shareAlbum(_: ShareFormState, form: FormData): Promise<ShareFormState> {
  const { account } = await requirePerson();
  const albumId = read(form, 'aid');
  const typed = { addresses: read(form, 'addresses'), message: read(form, 'message') };
  const answer = await unlessInvalid(
    media().shareAlbum({
      ownerId: account.userId,
      albumId,
      addresses: typed.addresses.split(/[\s,;]+/).filter(Boolean),
      message: typed.message,
    }),
    { denial: ShareDenial.SHARE_DENIAL_NO_ALBUM },
  );
  if (answer.denial !== undefined) return { error: SHARE_ERRORS[answer.denial], typed };
  // The page shows the new contacts at once, under "compartilhado atualmente com".
  revalidatePath('/album/share');
  return { done: true };
}

/** The link of one address stops opening the album; the others keep working. */
export async function revokeShare(form: FormData): Promise<void> {
  const { account } = await requirePerson();
  await unlessInvalid(
    media().revokeShare({ ownerId: account.userId, shareId: read(form, 'id') }),
    undefined,
  );
  redirect(shareAlbumLink(read(form, 'aid')));
}
