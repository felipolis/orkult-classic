import { status } from '@grpc/grpc-js';
import { Reach } from '@orkult/contracts/friends';
import {
  AlbumAudience,
  AlbumDenial,
  AlbumKind,
  CommentDenial,
  ShareDenial,
  TagDenial,
  UploadDenial,
  VideoDenial,
  VideosAudience,
} from '@orkult/contracts/media';
import {
  COMMENTS_PER_MINUTE,
  MAX_ALBUMS,
  MAX_SHARE_ADDRESSES,
  MAX_VIDEOS,
  PHOTOS_PER_PAGE,
  RECENT_PHOTOS,
  SHARES_PER_DAY,
} from '@orkult/contracts/media-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { FileStore } from '../src/files/file-store.js';
import { ImageScreening } from '../src/moderation/image-screening.js';
import { youtubeIdOf } from '../src/videos/youtube.js';
import {
  KNOWN_VIDEOS,
  type Midia,
  makePhotos,
  NOT_EMBEDDABLE,
  photo,
  SCRAPS_ALBUM,
  startMidia,
  uploadInto,
} from './support/midia.js';

let midia: Midia;

beforeAll(async () => {
  await makePhotos([3000, 2000]);
  midia = await startMidia();
}, 180_000);

afterAll(() => midia?.stop());

const EVERYONE = AlbumAudience.ALBUM_AUDIENCE_EVERYONE;
const FRIENDS = AlbumAudience.ALBUM_AUDIENCE_FRIENDS;
const CHOSEN = AlbumAudience.ALBUM_AUDIENCE_CHOSEN;
const AREA = { x: 0.1, y: 0.1, width: 0.2, height: 0.2 };

type People<Count extends number, Made extends string[] = []> = Made['length'] extends Count
  ? Made
  : People<Count, [...Made, string]>;

function people<Count extends number>(count: Count): People<Count> {
  return Array.from({ length: count }, () => midia.newPerson()) as People<Count>;
}

describe('albums', () => {
  test('each sees the albums kept for them: everyone, friends, or the chosen', async () => {
    const [ana, bia, caio, davi] = people(4);
    midia.befriend(ana, bia);
    midia.befriend(ana, caio);
    const open = await midia.newAlbum(ana, EVERYONE);
    const friends = await midia.newAlbum(ana, FRIENDS);
    const chosen = await midia.newAlbum(ana, CHOSEN, [bia]);

    const seen = async (viewerId?: string) =>
      (await midia.listAlbums({ ownerId: ana, ...(viewerId ? { viewerId } : {}) })).albums
        .map(({ id }) => id)
        .toSorted();
    expect(await seen(ana)).toEqual([open, friends, chosen].toSorted());
    expect(await seen(bia)).toEqual([open, friends, chosen].toSorted());
    expect(await seen(caio)).toEqual([open, friends].toSorted());
    expect(await seen(davi)).toEqual([open]);
    // Signed out, nobody lists albums: a shared link opens one album, by its key.
    expect(await seen()).toEqual([]);

    expect((await midia.getAlbum({ albumId: chosen, viewerId: caio })).album).toBeUndefined();
    // Only the owner learns who else sees it.
    const asBia = (await midia.getAlbum({ albumId: chosen, viewerId: bia })).album;
    expect(asBia).toMatchObject({ chosenIds: [] });
    expect(asBia?.audience).toBeUndefined();
    const asAna = (await midia.getAlbum({ albumId: chosen, viewerId: ana })).album;
    expect(asAna).toMatchObject({ chosenIds: [bia], audience: CHOSEN });
  });

  test('a friend who stops being one stops seeing, and the chosen must be friends', async () => {
    const [ana, bia, caio] = people(3);
    midia.befriend(ana, bia);
    midia.group(ana, '77', [bia]);
    const album = await midia.newAlbum(ana, FRIENDS);
    expect((await midia.getAlbum({ albumId: album, viewerId: bia })).album).toBeDefined();
    midia.unfriend(ana, bia);
    expect((await midia.getAlbum({ albumId: album, viewerId: bia })).album).toBeUndefined();

    const draft = { title: 'Festa', description: '', audience: CHOSEN, chosenGroupIds: [] };
    expect(
      (await midia.createAlbum({ ownerId: ana, draft: { ...draft, chosenIds: [caio] } })).outcome,
    ).toEqual({ $case: 'denial', value: AlbumDenial.ALBUM_DENIAL_NOBODY_CHOSEN });
    midia.befriend(ana, bia);
    const byGroup = await midia.createAlbum({
      ownerId: ana,
      draft: { ...draft, chosenIds: [caio], chosenGroupIds: ['77'] },
    });
    expect(byGroup.outcome).toMatchObject({ $case: 'created', value: { chosenIds: [bia] } });
  });

  test('of the friends Notificações names, only those who see the album hear of its photos', async () => {
    const [ana, bia, caio] = people(3);
    midia.befriend(ana, bia);
    midia.befriend(ana, caio);
    const friends = await midia.newAlbum(ana, FRIENDS);
    const chosen = await midia.newAlbum(ana, CHOSEN, [bia]);
    await midia.scrapPhoto(ana);
    const { albums } = await midia.listAlbums({ ownerId: ana, viewerId: ana });
    const scrapsAlbum = albums.find(({ kind }) => kind === AlbumKind.ALBUM_KIND_SCRAPS)?.id ?? '';

    const seenBy = (albumId: string) => midia.albumSeenBy({ albumId, userIds: [bia, caio] });
    expect(await seenBy(friends)).toEqual({ userIds: [bia, caio], title: 'Praia' });
    expect(await seenBy(chosen)).toEqual({ userIds: [bia], title: 'Praia' });
    expect(await seenBy(scrapsAlbum)).toEqual({ userIds: [], title: '' });

    await midia.deleteAlbum({ ownerId: ana, albumId: friends });
    expect(await seenBy(friends)).toEqual({ userIds: [], title: '' });
    const { media } = await midia.announced();
    expect(media.map(({ event }) => event)).toContainEqual({
      $case: 'albumDeleted',
      value: { albumId: friends, ownerId: ana },
    });
  });

  test(`at most ${MAX_ALBUMS}, even two at once, and all listed with their covers`, async () => {
    const [ana, bia] = people(2);
    midia.befriend(ana, bia);
    const album = await midia.newAlbum(ana, CHOSEN, [bia]);
    const first = await midia.upload(ana, album);
    const second = await midia.upload(ana, album);
    await midia.editPhoto({ ownerId: ana, photoId: second, caption: '', cover: true });
    await midia.database.query(
      `INSERT INTO albums (id, owner_id, title, description, audience)
       SELECT gen_random_uuid(), $1, 'Praia', '', 'everyone' FROM generate_series(1, $2)`,
      [ana, MAX_ALBUMS - 2],
    );

    const draft = {
      title: 'Mais um',
      description: '',
      audience: EVERYONE,
      chosenIds: [],
      chosenGroupIds: [],
    };
    const made = await Promise.all([1, 2, 3].map(() => midia.createAlbum({ ownerId: ana, draft })));
    expect(made.map(({ outcome }) => outcome?.$case).sort()).toEqual([
      'created',
      'denial',
      'denial',
    ]);
    expect(made.map(({ outcome }) => outcome?.value)).toContain(AlbumDenial.ALBUM_DENIAL_TOO_MANY);

    const { albums } = await midia.listAlbums({ ownerId: ana, viewerId: ana });
    expect(albums).toHaveLength(MAX_ALBUMS);
    const shown = albums.find(({ id }) => id === album);
    expect(shown).toMatchObject({ photoCount: 2, audience: CHOSEN, chosenIds: [bia] });
    expect(shown?.cover?.thumb).toContain(second);
    await midia.deletePhoto({ ownerId: ana, photoId: second });
    const after = (await midia.listAlbums({ ownerId: ana, viewerId: bia })).albums;
    expect(after.find(({ id }) => id === album)).toMatchObject({ photoCount: 1, chosenIds: [] });
    expect(after.find(({ id }) => id === album)?.cover?.thumb).toContain(first);
  });

  test('covers picked, photos moved and deleted at once: every call is answered', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana);
    const photoIds = await Promise.all([1, 2, 3, 4, 5, 6].map(() => midia.upload(ana, album)));
    await Promise.all(
      photoIds.flatMap((photoId, n) => [
        midia.editPhoto({ ownerId: ana, photoId, caption: 'oi', cover: true }),
        midia.movePhoto({ ownerId: ana, photoId, position: 6 - n }).catch((error) => {
          // Deleted meanwhile: that, and not a deadlock.
          expect(error.code).toBe(status.INVALID_ARGUMENT);
        }),
        ...(n === 0 ? [midia.deletePhoto({ ownerId: ana, photoId: photoIds[5] as string })] : []),
      ]),
    ).catch((error) => expect(error.code).toBe(status.INVALID_ARGUMENT));
  });

  test('a title is needed and kept short; someone without a profile has no albums', async () => {
    const [ana] = people(1);
    const draft = { description: '', audience: EVERYONE, chosenIds: [], chosenGroupIds: [] };
    expect(
      (await midia.createAlbum({ ownerId: ana, draft: { ...draft, title: '  ' } })).outcome,
    ).toEqual({
      $case: 'denial',
      value: AlbumDenial.ALBUM_DENIAL_NO_TITLE,
    });
    expect(
      (await midia.createAlbum({ ownerId: ana, draft: { ...draft, title: 'x'.repeat(101) } }))
        .outcome,
    ).toEqual({ $case: 'denial', value: AlbumDenial.ALBUM_DENIAL_TOO_LONG });
    expect(
      (await midia.createAlbum({ ownerId: '424242', draft: { ...draft, title: 'Oi' } })).outcome,
    ).toEqual({
      $case: 'denial',
      value: AlbumDenial.ALBUM_DENIAL_NO_PROFILE,
    });
    await expect(
      midia.updateAlbum({
        ownerId: '424242',
        albumId: crypto.randomUUID(),
        draft: { ...draft, title: 'Oi' },
      }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});

describe('sending photos', () => {
  test('the worker turns the photo upright, leaves out where it was taken and makes both sizes', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana);
    const sent = await sharp(photo(3000, 2000)).metadata();
    expect([sent.orientation, sent.exif?.toString('latin1')]).toEqual([
      6,
      expect.stringContaining('Orkult test camera'),
    ]);
    await midia.announced();
    const photoId = await midia.upload(ana, album, photo(3000, 2000));

    const { photo: shown, album: inAlbum } = await midia.getPhoto({ photoId, viewerId: ana });
    // On its side in the file: upright, it is taller than wide.
    expect(shown).toMatchObject({ processing: false, width: 683, height: 1024 });
    expect(inAlbum).toMatchObject({ photoCount: 1 });
    // "a 1ª foto vira capa".
    expect(inAlbum?.cover?.thumb).toBe(shown?.files?.thumb);

    const large = Buffer.from(await (await fetch(shown?.files?.large ?? '')).arrayBuffer());
    const thumb = Buffer.from(await (await fetch(shown?.files?.thumb ?? '')).arrayBuffer());
    const [largeData, thumbData] = await Promise.all([
      sharp(large).metadata(),
      sharp(thumb).metadata(),
    ]);
    expect(largeData).toMatchObject({ format: 'jpeg', width: 683, height: 1024 });
    expect(largeData.exif).toBeUndefined();
    expect(largeData.orientation).toBeUndefined();
    expect(thumbData).toMatchObject({ width: 100, height: 150 });
    // The original is gone, and no file opens without the signature.
    const { rows } = await midia.database.query(`SELECT state FROM photos WHERE id = $1`, [
      photoId,
    ]);
    expect(rows).toEqual([{ state: 'ready' }]);
    expect((await fetch((shown?.files?.large ?? '').split('?')[0] ?? '')).status).toBe(403);

    const [added] = (await midia.announced()).media.filter(
      ({ event: each }) => each?.$case === 'photosAdded',
    );
    expect(added?.event).toEqual({
      $case: 'photosAdded',
      value: { ownerId: ana, albumId: album, photoIds: [photoId] },
    });
  });

  test('a file that is no photo is rejected, shown nowhere, and goes with whatever comes after', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana);
    const junk = new Uint8Array(Buffer.from('<?php echo 1;'));
    const { outcome } = await midia.startUpload({
      ownerId: ana,
      into: { $case: 'albumId', value: album },
      contentType: 'image/jpeg',
      size: junk.length,
    });
    if (outcome?.$case !== 'upload') throw new Error('no upload');
    const { photoId, address } = outcome.value;
    await fetch(address, { method: 'PUT', body: junk });
    await midia.finishUpload({ ownerId: ana, photoId });
    await midia.deliver();
    await midia.processed(photoId);

    // The row stays a while: it counts in the hour, as any other try.
    const state = async () =>
      (await midia.database.query('SELECT state FROM photos WHERE id = $1', [photoId])).rows[0]
        ?.state;
    expect(await state()).toBe('rejected');
    expect((await midia.getAlbum({ albumId: album, viewerId: ana })).photos).toEqual([]);

    // The signed address still works for a few minutes: what it brings again goes too.
    expect((await fetch(address, { method: 'PUT', body: junk })).ok).toBe(true);
    await midia.age(photoId);
    await midia.cleanUp();
    expect(await state()).toBeUndefined();
    expect(await midia.service.get(FileStore).originalSize(photoId)).toBeUndefined();
  });

  test("only a photo, of at most 10 MB, into one's own album", async () => {
    const [ana, bia] = people(2);
    const album = await midia.newAlbum(ana);
    const start = (ownerId: string, contentType: string, size: number) =>
      midia.startUpload({ ownerId, into: uploadInto(album), contentType, size });
    expect((await start(ana, 'image/svg+xml', 10)).outcome).toEqual({
      $case: 'denial',
      value: UploadDenial.UPLOAD_DENIAL_NOT_A_PHOTO,
    });
    expect((await start(ana, 'image/jpeg', 10 * 1024 * 1024 + 1)).outcome).toEqual({
      $case: 'denial',
      value: UploadDenial.UPLOAD_DENIAL_TOO_BIG,
    });
    expect((await start(bia, 'image/jpeg', 10)).outcome).toEqual({
      $case: 'denial',
      value: UploadDenial.UPLOAD_DENIAL_NO_ALBUM,
    });
  });

  test('saying twice that the file arrived processes it once', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana);
    const photoId = await midia.send(ana, album, photo());
    await midia.finishUpload({ ownerId: ana, photoId });
    await midia.deliver();
    await midia.processed(photoId);
    const added = (await midia.announced()).media.filter(
      ({ event }) => event?.$case === 'photosAdded',
    );
    expect(added).toHaveLength(1);
  });

  test('the newest go first, and the owner puts any photo anywhere', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana);
    const first = await midia.upload(ana, album);
    const second = await midia.upload(ana, album);
    const third = await midia.upload(ana, album);
    const order = async () =>
      (await midia.getAlbum({ albumId: album, viewerId: ana })).photos.map(({ id }) => id);
    expect(await order()).toEqual([third, second, first]);

    await midia.movePhoto({ ownerId: ana, photoId: first, position: 1 });
    expect(await order()).toEqual([first, third, second]);
    await Promise.all([
      midia.movePhoto({ ownerId: ana, photoId: second, position: 1 }),
      midia.movePhoto({ ownerId: ana, photoId: third, position: 3 }),
    ]);
    expect((await order()).toSorted()).toEqual([first, second, third].toSorted());

    const { previousId, nextId, position } = await midia.getPhoto({
      photoId: (await order())[1] ?? '',
      viewerId: ana,
    });
    expect(position).toBe(2);
    expect([previousId, nextId]).toEqual([(await order())[0], (await order())[2]]);
  });

  test('a place is counted among the photos shown, while others are still being sent', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana);
    const first = await midia.upload(ana, album);
    const second = await midia.upload(ana, album);
    // Started, never finished: first in the album, and shown to nobody.
    await midia.startUpload({
      ownerId: ana,
      into: { $case: 'albumId', value: album },
      contentType: 'image/jpeg',
      size: 1_000,
    });
    // Shown: second, first. Second goes to the 2nd place of what the page shows.
    await midia.movePhoto({ ownerId: ana, photoId: second, position: 2 });
    const { photos } = await midia.getAlbum({ albumId: album, viewerId: ana });
    expect(photos.filter(({ processing }) => !processing).map(({ id }) => id)).toEqual([
      first,
      second,
    ]);
    const { position } = await midia.getPhoto({ photoId: second, viewerId: ana });
    expect(position).toBe(2);
  });

  test('an album opens 12 photos at a time, or all of them for whoever asks no page', async () => {
    const ana = midia.newPerson();
    const album = await midia.newAlbum(ana);
    await Promise.all(Array.from({ length: PHOTOS_PER_PAGE + 1 }, () => midia.upload(ana, album)));
    const at = (page?: number) => midia.getAlbum({ albumId: album, viewerId: ana, page });
    const all = (await at()).photos.map(({ id }) => id);
    expect(all).toHaveLength(PHOTOS_PER_PAGE + 1);
    const [first, second, beyond] = await Promise.all([at(1), at(2), at(3)]);
    expect([...first.photos, ...second.photos].map(({ id }) => id)).toEqual(all);
    expect(first.photos).toHaveLength(PHOTOS_PER_PAGE);
    expect(beyond).toMatchObject({ photos: [], total: PHOTOS_PER_PAGE + 1 });
  });

  test('a deleted photo leaves nothing behind once cleaned up', async () => {
    const [ana, bia] = people(2);
    midia.befriend(ana, bia);
    const album = await midia.newAlbum(ana);
    const photoId = await midia.upload(ana, album);
    await midia.commentPhoto({ authorId: bia, photoId, text: 'linda!' });
    const { photo: shown } = await midia.getPhoto({ photoId, viewerId: ana });

    await midia.deletePhoto({ ownerId: bia, photoId });
    expect((await midia.getPhoto({ photoId, viewerId: ana })).photo).toBeDefined();
    await midia.deletePhoto({ ownerId: ana, photoId });
    expect((await midia.getPhoto({ photoId, viewerId: ana })).photo).toBeUndefined();
    await midia.cleanUp();

    expect((await fetch(shown?.files?.large ?? '')).status).toBe(404);
    const { rowCount } = await midia.database.query('SELECT FROM cleanups');
    expect(rowCount).toBe(0);
  });
});

describe('photos added to scraps', () => {
  test('a photo of a scrap is no update for friends', async () => {
    const [ana] = people(1);
    await midia.announced();
    await midia.scrapPhoto(ana);
    const { media } = await midia.announced();
    expect(media.map(({ event }) => event?.$case)).not.toContain('photosAdded');
  });

  test('one album of scraps, made the first time, even by many sends at once', async () => {
    const [ana] = people(1);
    const photoIds = await Promise.all(Array.from({ length: 5 }, () => midia.scrapPhoto(ana)));
    const { albums } = await midia.listAlbums({ ownerId: ana, viewerId: ana });
    expect(albums).toHaveLength(1);
    expect(albums[0]).toMatchObject({
      kind: AlbumKind.ALBUM_KIND_SCRAPS,
      title: '',
      photoCount: photoIds.length,
      audience: EVERYONE,
    });
    // Its title is the site's, and everyone sees it, as everyone reads scraps.
    const albumId = albums[0]?.id ?? '';
    const draft = {
      title: 'Mine',
      description: '',
      audience: FRIENDS,
      chosenIds: [],
      chosenGroupIds: [],
    };
    await expect(midia.updateAlbum({ ownerId: ana, albumId, draft })).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });

  test("a scrap shows only a photo of its author's album of scraps", async () => {
    const [ana, bia, caio] = people(3);
    const ownAlbum = await midia.newAlbum(ana, FRIENDS);
    const [forScrap, inOwnAlbum] = await Promise.all([
      midia.scrapPhoto(ana),
      midia.upload(ana, ownAlbum),
    ]);
    const shown = async (authorId: string, photoId: string) =>
      (await midia.getScrapPhotos({ viewerId: caio, photos: [{ photoId, authorId }] })).photos;

    expect(await shown(ana, forScrap)).toEqual([
      expect.objectContaining({ id: forScrap, processing: false, files: expect.anything() }),
    ]);
    // Bia cannot show Ana's photo in a scrap of her own, nor Ana a photo of a private album.
    expect(await shown(bia, forScrap)).toEqual([]);
    expect(await shown(ana, inOwnAlbum)).toEqual([]);
  });

  test('a photo picked for a scrap shows nowhere until a scrap claims it, and goes if none does', async () => {
    const [ana, bia] = people(2);
    const picked = await midia.upload(ana, SCRAPS_ALBUM);
    const claimed = await midia.scrapPhoto(ana);
    const { albums } = await midia.listAlbums({ ownerId: ana, viewerId: bia });
    expect(albums[0]?.photoCount).toBe(1);
    const albumId = albums[0]?.id ?? '';
    const inAlbum = async () =>
      (await midia.getAlbum({ albumId, viewerId: ana })).photos.map(({ id }) => id);
    expect(await inAlbum()).toEqual([claimed]);
    expect((await midia.getPhoto({ photoId: picked, viewerId: ana })).photo).toBeUndefined();
    expect((await midia.getSummary({ ownerId: ana, viewerId: bia })).photoCount).toBe(1);

    // Only its author claims it, only for scraps, and a second try of the same scrap still can.
    const claim = async (authorId: string, photoId: string) =>
      (await midia.claimScrapPhoto({ authorId, photoId })).claimed;
    const own = await midia.upload(ana, await midia.newAlbum(ana));
    expect(await claim(bia, picked)).toBe(false);
    expect(await claim(ana, own)).toBe(false);
    expect(await claim(ana, claimed)).toBe(true);
    // Nor can anyone send a photo straight into the album of scraps, unclaimed or not.
    await expect(midia.send(ana, albumId, photo())).rejects.toThrow(/no upload/);

    await midia.age(picked);
    await midia.cleanUp();
    expect(await claim(ana, picked)).toBe(false);
    expect(await inAlbum()).toEqual([claimed]);
  });
});

describe('comments and tags', () => {
  test('"só se comenta foto de amigo": the owner and friends who see it', async () => {
    const [ana, bia, caio] = people(3);
    midia.befriend(ana, bia);
    const album = await midia.newAlbum(ana);
    const photoId = await midia.upload(ana, album);

    const written = await midia.commentPhoto({ authorId: bia, photoId, text: '[b]que dia[/b]' });
    expect(written.outcome).toMatchObject({
      $case: 'written',
      value: { authorId: bia, html: '<b>que dia</b>' },
    });
    expect((await midia.commentPhoto({ authorId: caio, photoId, text: 'oi' })).outcome).toEqual({
      $case: 'denial',
      value: CommentDenial.COMMENT_DENIAL_NOT_ALLOWED,
    });
    expect((await midia.commentPhoto({ authorId: ana, photoId, text: '   ' })).outcome).toEqual({
      $case: 'denial',
      value: CommentDenial.COMMENT_DENIAL_EMPTY,
    });
    await midia.commentPhoto({ authorId: ana, photoId, text: 'valeu' });

    const comments = async () =>
      (await midia.getPhoto({ photoId, viewerId: ana })).comments.map(({ authorId }) => authorId);
    expect(await comments()).toEqual([ana, bia]);
    const commentId = written.outcome?.$case === 'written' ? written.outcome.value.id : '';
    await midia.removeComment({ userId: caio, photoId, commentId });
    expect(await comments()).toEqual([ana, bia]);
    await midia.removeComment({ userId: ana, photoId, commentId });
    expect(await comments()).toEqual([ana]);
  });

  test('the home lists the five latest comments of others, without the ones taken away', async () => {
    const [ana, bia] = people(2);
    midia.befriend(ana, bia);
    const photoId = await midia.upload(ana, await midia.newAlbum(ana));
    const latest = async () =>
      (await midia.latestComments({ ownerId: ana })).comments.map(({ comment }) => comment?.html);
    await midia.commentPhoto({ authorId: ana, photoId, text: 'minha' });
    expect(await latest()).toEqual([]);
    const ids: string[] = [];
    for (const text of ['1', '2', '3', '4', '5', '6']) {
      const { outcome } = await midia.commentPhoto({ authorId: bia, photoId, text });
      ids.push(outcome?.$case === 'written' ? outcome.value.id : '');
    }
    expect(await latest()).toEqual(['6', '5', '4', '3', '2']);
    await midia.removeComment({ userId: bia, photoId, commentId: ids[4] ?? '' });
    expect(await latest()).toEqual(['6', '4', '3', '2', '1']);
    expect((await midia.latestComments({ ownerId: bia })).comments).toEqual([]);
    await midia.deletePhoto({ ownerId: ana, photoId });
    expect(await latest()).toEqual([]);
  });

  test('many comments come in pages, the newest first, and none is left out', async () => {
    const [ana] = people(1);
    const photoId = await midia.upload(ana, await midia.newAlbum(ana));
    const typed = Array.from({ length: 45 }, (_, n) => String(n));
    for (const text of typed) {
      await midia.forgetFlood(ana);
      await midia.commentPhoto({ authorId: ana, photoId, text });
    }

    const read: string[] = [];
    const sizes: number[] = [];
    let commentsBefore: string | undefined;
    do {
      const page = await midia.getPhoto({ photoId, viewerId: ana, commentsBefore });
      expect(page.commentTotal).toBe(typed.length);
      read.push(...page.comments.map(({ html }) => html));
      sizes.push(page.comments.length);
      commentsBefore = page.olderComments ? page.comments.at(-1)?.id : undefined;
    } while (commentsBefore);
    expect(sizes).toEqual([20, 20, 5]);
    expect(read).toEqual(typed.toReversed());
  });

  test(`at most ${COMMENTS_PER_MINUTE} comments a minute, even all at once`, async () => {
    const [ana] = people(1);
    const photoId = await midia.upload(ana, await midia.newAlbum(ana));
    const answers = await Promise.all(
      Array.from({ length: COMMENTS_PER_MINUTE + 5 }, () =>
        midia.commentPhoto({ authorId: ana, photoId, text: 'oi' }),
      ),
    );

    const denied = answers.filter(({ outcome }) => outcome?.$case === 'denial');
    expect(denied).toHaveLength(5);
    expect(denied[0]?.outcome?.value).toBe(CommentDenial.COMMENT_DENIAL_TOO_FAST);
    expect((await midia.getPhoto({ photoId, viewerId: ana })).commentTotal).toBe(
      COMMENTS_PER_MINUTE,
    );
  });

  test('friends tag their friends; whoever may see the photo hears of it and finds it', async () => {
    const [ana, bia, caio, davi] = people(4);
    midia.befriend(ana, bia);
    midia.befriend(bia, caio);
    const album = await midia.newAlbum(ana, FRIENDS);
    const photoId = await midia.upload(ana, album);
    await midia.announced();

    expect(await midia.tagPhoto({ taggerId: bia, photoId, personId: caio, area: AREA })).toEqual(
      {},
    );
    expect(await midia.tagPhoto({ taggerId: bia, photoId, personId: caio, area: AREA })).toEqual({
      denial: TagDenial.TAG_DENIAL_ALREADY_TAGGED,
    });
    expect(await midia.tagPhoto({ taggerId: bia, photoId, personId: davi, area: AREA })).toEqual({
      denial: TagDenial.TAG_DENIAL_NOT_FRIENDS,
    });
    expect(await midia.tagPhoto({ taggerId: caio, photoId, personId: bia, area: AREA })).toEqual({
      denial: TagDenial.TAG_DENIAL_NOT_ALLOWED,
    });
    // Tagging oneself tells nobody; Caio cannot open the photo, so he is not sent to it.
    expect(await midia.tagPhoto({ taggerId: ana, photoId, personId: ana, area: AREA })).toEqual({});
    expect(await midia.tagPhoto({ taggerId: ana, photoId, personId: bia, area: AREA })).toEqual({});

    const { media } = await midia.announced();
    expect(media).toEqual([
      {
        key: bia,
        event: { $case: 'tagged', value: { photoId, ownerId: ana, personId: bia, taggerId: ana } },
      },
    ]);

    // Caio is no friend of Ana: "fotos comigo" shows him the photo only where he may see it.
    expect(
      (await midia.listPhotosOf({ personId: caio, viewerId: bia })).photos.map(({ id }) => id),
    ).toEqual([photoId]);
    expect((await midia.listPhotosOf({ personId: caio, viewerId: caio })).photos).toEqual([]);

    await midia.removeTag({ userId: caio, photoId, personId: caio });
    expect(
      (await midia.getPhoto({ photoId, viewerId: ana })).tags.map(({ personId }) => personId),
    ).toEqual([ana, bia]);
  });

  test('the owner widens who comments: friends of friends, then everyone who sees the photo', async () => {
    const [ana, bia, caio, davi] = people(4);
    midia.befriend(ana, bia);
    midia.befriend(bia, caio);
    const photoId = await midia.upload(ana, await midia.newAlbum(ana));
    const comment = async (authorId: string) =>
      (await midia.commentPhoto({ authorId, photoId, text: 'oi' })).outcome?.$case;

    expect((await midia.getPhotoSettings({ userId: ana })).settings).toEqual({
      commenters: Reach.REACH_FRIENDS,
      taggable: true,
    });
    expect(await comment(caio)).toBe('denial');
    expect((await midia.getPhoto({ photoId, viewerId: caio })).mayComment).toBe(false);

    await midia.setPhotoSettings({
      userId: ana,
      settings: { commenters: Reach.REACH_FRIENDS_OF_FRIENDS, taggable: true },
    });
    expect(await comment(caio)).toBe('written');
    expect((await midia.getPhoto({ photoId, viewerId: caio })).mayComment).toBe(true);
    expect(await comment(davi)).toBe('denial');

    await midia.setPhotoSettings({
      userId: ana,
      settings: { commenters: Reach.REACH_EVERYONE, taggable: true },
    });
    expect(await comment(davi)).toBe('written');

    // Everyone means everyone who may see the photo, never more.
    const closed = await midia.upload(ana, await midia.newAlbum(ana, FRIENDS));
    expect(
      (await midia.commentPhoto({ authorId: davi, photoId: closed, text: 'oi' })).outcome,
    ).toEqual({ $case: 'denial', value: CommentDenial.COMMENT_DENIAL_NOT_ALLOWED });
  });

  test('someone who turned tagging off is not tagged by others, but still tags themself', async () => {
    const [ana, bia] = people(2);
    midia.befriend(ana, bia);
    const photoId = await midia.upload(ana, await midia.newAlbum(ana));
    await midia.setPhotoSettings({
      userId: bia,
      settings: { commenters: Reach.REACH_FRIENDS, taggable: false },
    });

    expect(await midia.tagPhoto({ taggerId: ana, photoId, personId: bia, area: AREA })).toEqual({
      denial: TagDenial.TAG_DENIAL_TURNED_OFF,
    });
    expect(await midia.tagPhoto({ taggerId: bia, photoId, personId: bia, area: AREA })).toEqual({});
  });

  test('a choice outside the three is refused', async () => {
    const [ana] = people(1);
    await expect(
      midia.setPhotoSettings({
        userId: ana,
        settings: { commenters: Reach.REACH_UNSPECIFIED, taggable: true },
      }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });

  test('an area must stay on the photo', async () => {
    const [ana] = people(1);
    const photoId = await midia.upload(ana, await midia.newAlbum(ana));
    await expect(
      midia.tagPhoto({ taggerId: ana, photoId, personId: ana, area: { ...AREA, x: 0.9 } }),
    ).rejects.toMatchObject({ code: status.INVALID_ARGUMENT });
  });
});

describe('sharing an album', () => {
  test('each address gets its own link, which opens that album alone until revoked', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana, FRIENDS);
    const other = await midia.newAlbum(ana, FRIENDS);
    await midia.upload(ana, album);
    await midia.announced();

    expect(
      await midia.shareAlbum({
        ownerId: ana,
        albumId: album,
        addresses: ['Tia@Example.com', 'tia@example.com', 'primo@example.com'],
        message: 'olha só',
      }),
    ).toEqual({});
    const [shared] = (await midia.announced()).shares;
    expect(shared?.key).toBe(ana);
    expect(shared?.event).toMatchObject({
      albumId: album,
      message: 'olha só',
    });
    const [tia, primo] = shared?.event.sharedWith ?? [];
    expect([tia?.address, primo?.address]).toEqual(['tia@example.com', 'primo@example.com']);

    const asTia = await midia.getAlbum({ albumId: album, shareKey: tia?.linkKey ?? '' });
    expect(asTia.photos).toHaveLength(1);
    // The link of the e-mail names the album by its key alone.
    expect((await midia.getAlbum({ albumId: '', shareKey: tia?.linkKey ?? '' })).album?.id).toBe(
      album,
    );
    expect(
      (await midia.getAlbum({ albumId: other, shareKey: tia?.linkKey ?? '' })).album,
    ).toBeUndefined();
    const photoId = asTia.photos[0]?.id ?? '';
    expect((await midia.getPhoto({ photoId, shareKey: tia?.linkKey ?? '' })).photo).toBeDefined();

    const { shares } = await midia.listShares({ ownerId: ana, albumId: album });
    expect(shares.map(({ address }) => address).toSorted()).toEqual([
      'primo@example.com',
      'tia@example.com',
    ]);
    await midia.revokeShare({ ownerId: ana, shareId: tia?.shareId ?? '' });
    expect(
      (await midia.getAlbum({ albumId: album, shareKey: tia?.linkKey ?? '' })).album,
    ).toBeUndefined();
    expect(
      (await midia.getAlbum({ albumId: album, shareKey: primo?.linkKey ?? '' })).album,
    ).toBeDefined();
  });

  test('signed out, a made-up or revoked key opens nothing, not even an album for everyone', async () => {
    const [ana] = people(1);
    const open = await midia.newAlbum(ana, EVERYONE);
    const shared = await midia.newAlbum(ana, FRIENDS);
    await midia.shareAlbum({
      ownerId: ana,
      albumId: shared,
      addresses: ['tia@example.com'],
      message: '',
    });
    const [tia] = (await midia.announced()).shares[0]?.event.sharedWith ?? [];
    const madeUp = 'A'.repeat(43);
    expect((await midia.getAlbum({ albumId: open, shareKey: madeUp })).album).toBeUndefined();
    // A real key opens its own album, and no other.
    expect(
      (await midia.getAlbum({ albumId: open, shareKey: tia?.linkKey ?? '' })).album,
    ).toBeUndefined();
    await midia.revokeShare({ ownerId: ana, shareId: tia?.shareId ?? '' });
    expect(
      (await midia.getAlbum({ albumId: '', shareKey: tia?.linkKey ?? '' })).album,
    ).toBeUndefined();
  });

  test('addresses are checked, and a day allows only so many, even all at once', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana);
    const share = (addresses: string[]) =>
      midia.shareAlbum({ ownerId: ana, albumId: album, addresses, message: '' });
    expect(await share([])).toEqual({ denial: ShareDenial.SHARE_DENIAL_NO_ADDRESS });
    expect(await share(['não é e-mail'])).toEqual({
      denial: ShareDenial.SHARE_DENIAL_INVALID_ADDRESS,
    });
    const many = (count: number, from: number) =>
      Array.from({ length: count }, (_, index) => `pessoa${from + index}@example.com`);
    expect(await share(many(MAX_SHARE_ADDRESSES + 1, 0))).toEqual({
      denial: ShareDenial.SHARE_DENIAL_TOO_MANY_ADDRESSES,
    });

    const rounds = Math.ceil(SHARES_PER_DAY / MAX_SHARE_ADDRESSES) + 2;
    const answers = await Promise.all(
      Array.from({ length: rounds }, (_, round) => share(many(MAX_SHARE_ADDRESSES, round * 100))),
    );
    const allowed = answers.filter((answer) => answer.denial === undefined).length;
    expect(allowed).toBe(Math.floor(SHARES_PER_DAY / MAX_SHARE_ADDRESSES));
    expect(
      answers.filter(({ denial }) => denial === ShareDenial.SHARE_DENIAL_TOO_MANY_TODAY),
    ).toHaveLength(rounds - allowed);
  });
});

describe('favorite videos', () => {
  test('the addresses YouTube gives are understood, and nothing else', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1',
      'http://youtu.be/dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
    ]) {
      expect(youtubeIdOf(url)).toBe('dQw4w9WgXcQ');
    }
    for (const url of [
      'https://evil.example/watch?v=dQw4w9WgXcQ',
      'javascript:alert(1)//youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=short',
      'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
    ]) {
      expect(youtubeIdOf(url)).toBeUndefined();
    }
  });

  test('the title comes from YouTube; a video unknown or not embeddable is refused', async () => {
    const [ana] = people(1);
    const add = (url: string) => midia.addVideo({ ownerId: ana, url });
    expect((await add('https://youtu.be/dQw4w9WgXcQ')).outcome).toMatchObject({
      $case: 'added',
      value: { youtubeId: 'dQw4w9WgXcQ', title: KNOWN_VIDEOS.dQw4w9WgXcQ },
    });
    expect((await add('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).outcome).toEqual({
      $case: 'denial',
      value: VideoDenial.VIDEO_DENIAL_ALREADY_ADDED,
    });
    expect((await add('https://youtu.be/bbbbbbbbbbb')).outcome).toEqual({
      $case: 'denial',
      value: VideoDenial.VIDEO_DENIAL_NOT_FOUND,
    });
    expect((await add(`https://youtu.be/${NOT_EMBEDDABLE}`)).outcome).toEqual({
      $case: 'denial',
      value: VideoDenial.VIDEO_DENIAL_NOT_FOUND,
    });
    expect((await add('https://vimeo.com/1')).outcome).toEqual({
      $case: 'denial',
      value: VideoDenial.VIDEO_DENIAL_INVALID_URL,
    });
  });

  test('adding and removing a video are told, with its title, for the updates of friends', async () => {
    const [ana] = people(1);
    await midia.announced();
    const { outcome } = await midia.addVideo({ ownerId: ana, url: 'https://youtu.be/dQw4w9WgXcQ' });
    if (outcome?.$case !== 'added') throw new Error('not added');
    const videoId = outcome.value.id;
    await midia.removeVideo({ ownerId: ana, videoId });
    await midia.removeVideo({ ownerId: ana, videoId });

    const { media } = await midia.announced();
    expect(media.map(({ event }) => event)).toEqual([
      { $case: 'videoAdded', value: { videoId, ownerId: ana, title: KNOWN_VIDEOS.dQw4w9WgXcQ } },
      { $case: 'videoRemoved', value: { videoId, ownerId: ana } },
    ]);
  });

  test('one key says who sees them; friends by default', async () => {
    const [ana, bia, caio, davi] = people(4);
    midia.befriend(ana, bia);
    midia.befriend(bia, caio);
    await midia.addVideo({ ownerId: ana, url: 'https://youtu.be/9bZkp7q19f0' });
    const seen = async (viewerId: string) =>
      (await midia.listVideos({ ownerId: ana, viewerId })).videos.length;

    expect([await seen(ana), await seen(bia), await seen(caio), await seen(davi)]).toEqual([
      1, 1, 0, 0,
    ]);
    expect((await midia.listVideos({ ownerId: ana, viewerId: ana })).audience).toBe(
      VideosAudience.VIDEOS_AUDIENCE_FRIENDS,
    );
    expect((await midia.listVideos({ ownerId: ana, viewerId: bia })).audience).toBeUndefined();
    await midia.setVideosAudience({
      ownerId: ana,
      audience: VideosAudience.VIDEOS_AUDIENCE_FRIENDS_OF_FRIENDS,
    });
    expect([await seen(caio), await seen(davi)]).toEqual([1, 0]);
    await midia.setVideosAudience({
      ownerId: ana,
      audience: VideosAudience.VIDEOS_AUDIENCE_EVERYONE,
    });
    expect(await seen(davi)).toBe(1);
  });

  test(`at most ${MAX_VIDEOS}, even when added at once`, async () => {
    const [ana] = people(1);
    await midia.database.query(
      `INSERT INTO videos (id, owner_id, youtube_id, title)
       SELECT gen_random_uuid(), $1, lpad(n::text, 11, 'x'), 'v' FROM generate_series(1, $2) AS n`,
      [ana, MAX_VIDEOS - 1],
    );
    const outcomes = await Promise.all(
      Object.keys(KNOWN_VIDEOS).map((id) =>
        midia.addVideo({ ownerId: ana, url: `https://youtu.be/${id}` }),
      ),
    );
    expect(outcomes.map(({ outcome }) => outcome?.$case).toSorted()).toEqual(['added', 'denial']);
  });
});

describe('the profile', () => {
  test('counts and the newest photos and videos, as the viewer may see them', async () => {
    const [ana, bia] = people(2);
    midia.befriend(ana, bia);
    const open = await midia.newAlbum(ana, EVERYONE);
    const friends = await midia.newAlbum(ana, FRIENDS);
    const photoIds: string[] = [];
    for (let index = 0; index < RECENT_PHOTOS; index++)
      photoIds.push(await midia.upload(ana, open));
    const hidden = await midia.upload(ana, friends);
    await midia.tagPhoto({ taggerId: ana, photoId: hidden, personId: ana, area: AREA });
    await midia.addVideo({ ownerId: ana, url: 'https://youtu.be/dQw4w9WgXcQ' });

    const asBia = await midia.getSummary({ ownerId: ana, viewerId: bia });
    expect(asBia).toMatchObject({ photoCount: RECENT_PHOTOS + 1, videoCount: 1, photosOfCount: 1 });
    expect(asBia.recentPhotos.map(({ id }) => id)).toEqual(
      [hidden, ...photoIds.toReversed()].slice(0, RECENT_PHOTOS),
    );
    expect(asBia.recentVideos).toHaveLength(1);

    const signedOut = await midia.getSummary({ ownerId: ana });
    expect(signedOut).toMatchObject({ photoCount: 0, videoCount: 0, photosOfCount: 0 });
  });
});

describe('the photos of an event', () => {
  test('the owner and whoever is going add to one album, seen as the event is', async () => {
    const [ana, bia, caio, duda] = people(4);
    const eventId = crypto.randomUUID();
    midia.event(eventId, ana, [bia, caio], [bia]);
    const into = { eventId };

    expect((await midia.getEventAlbum({ viewerId: bia, eventId, photoCount: 4 })).album).toBe(
      undefined,
    );
    // Two first photos at once make one album.
    const [first, second] = await Promise.all([midia.upload(ana, into), midia.upload(bia, into)]);
    const { rows } = await midia.database.query(
      `SELECT owner_id::text AS owner FROM albums WHERE event_id = $1`,
      [eventId],
    );
    expect(rows).toEqual([{ owner: ana }]);

    const shown = await midia.getEventAlbum({ viewerId: caio, eventId, photoCount: 4 });
    expect(shown.album).toMatchObject({ kind: AlbumKind.ALBUM_KIND_EVENT, eventId, photoCount: 2 });
    expect(shown.photos.map(({ id }) => id).sort()).toEqual([first, second].sort());
    // Someone who does not see the event sees nothing of it, nor through the album's address.
    const albumId = shown.album?.id ?? '';
    expect(await midia.getEventAlbum({ viewerId: duda, eventId, photoCount: 4 })).toEqual({
      photos: [],
    });
    expect((await midia.getAlbum({ albumId, viewerId: duda })).album).toBeUndefined();
    expect((await midia.getPhoto({ photoId: first, viewerId: duda })).photo).toBeUndefined();
    // Not among the owner's albums, and never shared by a link.
    expect((await midia.listAlbums({ ownerId: ana, viewerId: ana })).albums).toEqual([]);
    expect(
      await midia.shareAlbum({ ownerId: ana, albumId, addresses: ['x@example.com'], message: '' }),
    ).toEqual({ denial: ShareDenial.SHARE_DENIAL_NO_ALBUM });
    await midia.deleteAlbum({ ownerId: ana, albumId });
    expect((await midia.getAlbum({ albumId, viewerId: ana })).photos).toHaveLength(2);
  });

  test('only those Eventos lets in send photos, and the owner takes any away', async () => {
    const [ana, bia, caio] = people(3);
    const eventId = crypto.randomUUID();
    midia.event(eventId, ana, 'all', [bia]);
    const start = (ownerId: string) =>
      midia.startUpload({
        ownerId,
        into: uploadInto({ eventId }),
        contentType: 'image/jpeg',
        size: 100,
      });
    expect((await start(caio)).outcome).toEqual({
      $case: 'denial',
      value: UploadDenial.UPLOAD_DENIAL_NO_ALBUM,
    });
    const anasPhoto = await midia.upload(ana, { eventId });
    const biasPhoto = await midia.upload(bia, { eventId });
    // Whoever sent a photo does not pick the album's cover.
    await midia.editPhoto({ ownerId: bia, photoId: biasPhoto, caption: 'nós', cover: true });
    const { rows } = await midia.database.query('SELECT cover_id FROM albums WHERE event_id = $1', [
      eventId,
    ]);
    expect(rows[0].cover_id).toBe(anasPhoto);

    await midia.deletePhoto({ ownerId: caio, photoId: biasPhoto });
    expect((await midia.getPhoto({ photoId: biasPhoto, viewerId: caio })).photo).toBeDefined();
    await midia.deletePhoto({ ownerId: ana, photoId: biasPhoto });
    expect((await midia.getPhoto({ photoId: biasPhoto, viewerId: caio })).photo).toBeUndefined();
  });
});

describe('denunciar abuso', () => {
  test('whoever sees the photo reports it; the staff get a copy of 400 px, its album and caption', async () => {
    const [ana, bia] = people(2);
    const album = await midia.newAlbum(ana);
    const photoId = await midia.upload(ana, album);
    await midia.editPhoto({ ownerId: ana, photoId, caption: 'na praia', cover: false });
    await midia.announced();

    const { reported } = await midia.reportPhoto({
      reporterId: bia,
      photoId,
      reason: Reason.REASON_NUDITY,
      details: '',
    });

    expect(reported).toBe(true);
    const [sent, ...more] = (await midia.announced()).reports;
    expect(more).toEqual([]);
    const kind = ContentKind.CONTENT_KIND_PHOTO;
    expect(sent).toMatchObject({
      key: `${kind}:${photoId}`,
      report: {
        content: { kind, id: photoId, authorId: ana, placeId: album },
        reporterId: bia,
        reason: Reason.REASON_NUDITY,
        evidence: { title: 'Praia', text: 'na praia' },
      },
    });
    expect(await sharp(sent?.report.evidence?.image).metadata()).toMatchObject({
      format: 'jpeg',
      width: 300,
      height: 400,
    });
  });

  test('a known illegal image is refused, and goes to the staff with a copy and no reporter', async () => {
    const [ana] = people(1);
    const album = await midia.newAlbum(ana);
    const screening = midia.service.get(ImageScreening);
    vi.spyOn(screening, 'isKnownIllegal').mockResolvedValueOnce(true);
    await midia.announced();

    const photoId = await midia.upload(ana, album);

    const { rows } = await midia.database.query('SELECT state FROM photos WHERE id = $1', [
      photoId,
    ]);
    expect(rows).toEqual([{ state: 'rejected' }]);
    expect((await midia.getAlbum({ albumId: album, viewerId: ana })).photos).toEqual([]);
    const kind = ContentKind.CONTENT_KIND_PHOTO;
    const { reports, media } = await midia.announced();
    // Nothing tells friends of it: only the upload that started the worker went out.
    expect(media.map(({ event }) => event?.$case)).toEqual(['uploaded']);
    expect(reports).toMatchObject([
      {
        key: `${kind}:${photoId}`,
        report: {
          content: { kind, id: photoId, authorId: ana, placeId: album },
          reporterId: '',
          reason: Reason.REASON_CHILD_ABUSE,
        },
      },
    ]);
    expect((await sharp(reports[0]?.report.evidence?.image).metadata()).format).toBe('jpeg');
  });

  test('not a photo you cannot see, nor your own, and only the reasons of a photo', async () => {
    const [ana, bia] = people(2);
    const hidden = await midia.upload(ana, await midia.newAlbum(ana, FRIENDS));
    const report = (reporterId: string, photoId: string, reason = Reason.REASON_OTHER) =>
      midia.reportPhoto({ reporterId, photoId, reason, details: '' });

    expect((await report(bia, hidden)).reported).toBe(false);
    expect((await report(ana, hidden)).reported).toBe(false);
    await expect(report(bia, hidden, Reason.REASON_FAKE)).rejects.toMatchObject({
      code: status.INVALID_ARGUMENT,
    });
  });

  test('the staff mark a photo unsafe, its album cover too, or remove it with its files', async () => {
    const ana = midia.newPerson();
    const album = await midia.newAlbum(ana);
    const [marked, removed] = [await midia.upload(ana, album), await midia.upload(ana, album)];
    const content = (id: string) => ({
      kind: ContentKind.CONTENT_KIND_PHOTO,
      id,
      authorId: ana,
      placeId: album,
    });

    await midia.staffSay({ $case: 'marked', value: { content: content(marked), unsafe: true } });
    await midia.staffSay({ $case: 'removed', value: { content: content(removed) } });

    await vi.waitFor(
      async () => {
        expect((await midia.getPhoto({ photoId: marked, viewerId: ana })).photo?.unsafe).toBe(true);
        expect((await midia.getPhoto({ photoId: removed, viewerId: ana })).photo).toBeUndefined();
      },
      { timeout: 20_000, interval: 200 },
    );
    // The first photo is the cover, and the album says it is unsafe.
    expect((await midia.getAlbum({ albumId: album, viewerId: ana })).album?.coverUnsafe).toBe(true);
    await midia.cleanUp();
    await expect(midia.service.get(FileStore).read(removed, 'large')).rejects.toThrow();
  });
});

describe('leaving Orkult', () => {
  test("a guest's photos leave an event's album; its owner takes the whole album", async () => {
    const [ana, bia, caio] = people(3);
    const eventId = crypto.randomUUID();
    midia.event(eventId, ana, 'all', [bia, caio]);
    const anasPhoto = await midia.upload(ana, { eventId });
    const biasPhoto = await midia.upload(bia, { eventId });
    const caiosPhoto = await midia.upload(caio, { eventId });
    const erased = (userId: string) =>
      vi.waitFor(async () => {
        const { rowCount } = await midia.database.query(
          'SELECT FROM erased_users WHERE user_id = $1',
          [userId],
        );
        expect(rowCount).toBe(1);
      }, 15_000);

    await midia.deleteAccount(bia);
    await erased(bia);
    const { photos } = await midia.getEventAlbum({ viewerId: caio, eventId, photoCount: 4 });
    expect(photos.map(({ id }) => id).sort()).toEqual([anasPhoto, caiosPhoto].sort());
    expect((await midia.getPhoto({ photoId: biasPhoto, viewerId: caio })).photo).toBeUndefined();

    await midia.deleteAccount(ana);
    await erased(ana);
    expect(await midia.getEventAlbum({ viewerId: caio, eventId, photoCount: 4 })).toEqual({
      photos: [],
    });
    expect((await midia.getPhoto({ photoId: caiosPhoto, viewerId: caio })).photo).toBeUndefined();
    // Eventos may still name the owner for a moment: the album is not made again.
    const late = await midia.startUpload({
      ownerId: caio,
      into: uploadInto({ eventId }),
      contentType: 'image/jpeg',
      size: 1_000,
    });
    expect(late.outcome).toEqual({
      $case: 'denial',
      value: UploadDenial.UPLOAD_DENIAL_NO_ALBUM,
    });
  });

  test('everything of theirs goes, and nothing of theirs can be written after', async () => {
    const [ana, bia] = people(2);
    midia.befriend(ana, bia);
    const album = await midia.newAlbum(ana);
    const photoId = await midia.upload(ana, album);
    const biasAlbum = await midia.newAlbum(bia);
    const biasPhoto = await midia.upload(bia, biasAlbum);
    await midia.commentPhoto({ authorId: ana, photoId: biasPhoto, text: 'oi' });
    await midia.tagPhoto({ taggerId: ana, photoId: biasPhoto, personId: bia, area: AREA });
    await midia.addVideo({ ownerId: ana, url: 'https://youtu.be/dQw4w9WgXcQ' });
    const closedToTags = { commenters: Reach.REACH_FRIENDS, taggable: false };
    await midia.setPhotoSettings({ userId: ana, settings: closedToTags });

    await midia.deleteAccount(ana);
    const deadline = Date.now() + 15_000;
    while (
      (await midia.database.query('SELECT FROM erased_users WHERE user_id = $1', [ana]))
        .rowCount === 0
    ) {
      if (Date.now() > deadline) throw new Error('never erased');
      await new Promise((done) => setTimeout(done, 100));
    }
    await midia.cleanUp();

    expect((await midia.getPhoto({ photoId, viewerId: bia })).photo).toBeUndefined();
    const onBias = await midia.getPhoto({ photoId: biasPhoto, viewerId: bia });
    expect(onBias.comments).toEqual([]);
    expect(onBias.tags).toEqual([]);
    for (const table of ['albums', 'videos']) {
      const { rowCount } = await midia.database.query(`SELECT FROM ${table} WHERE owner_id = $1`, [
        ana,
      ]);
      expect(rowCount).toBe(0);
    }
    // A page left open does not bring the settings back.
    await midia.setPhotoSettings({ userId: ana, settings: closedToTags });
    const { rowCount } = await midia.database.query(
      'SELECT FROM photo_settings WHERE user_id = $1',
      [ana],
    );
    expect(rowCount).toBe(0);
    expect(
      (
        await midia.createAlbum({
          ownerId: ana,
          draft: {
            title: 'x',
            description: '',
            audience: EVERYONE,
            chosenIds: [],
            chosenGroupIds: [],
          },
        })
      ).outcome,
    ).toEqual({ $case: 'denial', value: AlbumDenial.ALBUM_DENIAL_NO_PROFILE });
    expect(
      await midia.tagPhoto({ taggerId: bia, photoId: biasPhoto, personId: ana, area: AREA }),
    ).toEqual({
      denial: TagDenial.TAG_DENIAL_NOT_ALLOWED,
    });
  });
});
