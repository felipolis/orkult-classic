import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { AlbumKind, VideoDenial } from '@orkult/contracts/media';
import { albums, scrapWithPhoto, videos } from './albums.ts';
import { media, scraps } from './services.ts';

/** How long the worker of Mídia may take to make the sizes of one photo. */
const READY_WITHIN_MS = 60_000;

/**
 * Albums with their photos, tags and comments, favorite videos and a scrap with a photo, all
 * through the calls the site makes. An album already there by its title is left as it is.
 */
export async function addMedia(id: (key: string) => string): Promise<void> {
  for (const album of albums) {
    const owner = id(album.owner);
    const { albums: owned } = await media.listAlbums({ ownerId: owner, viewerId: owner });
    if (owned.some(({ title }) => title === album.title)) continue;

    const { outcome } = await media.createAlbum({
      ownerId: owner,
      draft: {
        title: album.title,
        description: album.description,
        audience: album.audience,
        chosenIds: (album.chosen ?? []).map(id),
        chosenGroupIds: [],
      },
    });
    if (outcome?.$case !== 'created') throw new Error(`${album.owner} could not make an album`);
    const albumId = outcome.value.id;

    for (const photo of album.photos) {
      const photoId = await upload(owner, albumId, photo.file);
      if (photo.caption) {
        await media.editPhoto({ ownerId: owner, photoId, caption: photo.caption, cover: false });
      }
      for (const { person, area } of photo.tags ?? []) {
        const { denial } = await media.tagPhoto({
          taggerId: owner,
          photoId,
          personId: id(person),
          area,
        });
        if (denial) throw new Error(`${album.owner} could not tag ${person}: ${denial}`);
      }
      for (const { from, text } of photo.comments ?? []) {
        const answer = await media.commentPhoto({ authorId: id(from), photoId, text });
        if (answer.outcome?.$case !== 'written')
          throw new Error(`${from} could not comment a photo of ${album.owner}`);
      }
    }
  }

  for (const { owner, url } of videos) {
    const { outcome } = await media.addVideo({ ownerId: id(owner), url });
    const added =
      outcome?.$case === 'added' || outcome?.value === VideoDenial.VIDEO_DENIAL_ALREADY_ADDED;
    if (!added) throw new Error(`${owner} could not add ${url}: ${JSON.stringify(outcome)}`);
  }

  // The album of scraps comes with the first photo put in a scrap.
  const { from, to, text, file } = scrapWithPhoto;
  const { albums: ofAuthor } = await media.listAlbums({ ownerId: id(from), viewerId: id(from) });
  if (!ofAuthor.some(({ kind }) => kind === AlbumKind.ALBUM_KIND_SCRAPS)) {
    const photoId = await send(id(from), { $case: 'scrapsAlbum', value: true }, file);
    const { outcome } = await scraps.sendScrap({
      authorId: id(from),
      ownerId: id(to),
      text,
      sendKey: randomUUID(),
      photoId,
    });
    if (outcome?.$case !== 'scrap') throw new Error(`${from} could not send a scrap with a photo`);
  }
}

type Into = { $case: 'albumId'; value: string } | { $case: 'scrapsAlbum'; value: true };

/** As the browser does: a signed address, the file sent there, Mídia told. */
async function send(ownerId: string, into: Into, file: string): Promise<string> {
  const image = await readFile(new URL(`../albums/${file}`, import.meta.url));
  const { outcome } = await media.startUpload({
    ownerId,
    into,
    contentType: 'image/jpeg',
    size: image.byteLength,
  });
  if (outcome?.$case !== 'upload') throw new Error(`${file} could not be sent: ${outcome?.value}`);
  const { photoId, address } = outcome.value;
  const sent = await fetch(address, { method: 'PUT', body: image });
  if (!sent.ok) throw new Error(`${file} did not reach the bucket: ${sent.status}`);
  await media.finishUpload({ ownerId, photoId });
  return photoId;
}

/** A photo of an album, once its sizes are made. One for a scrap only shows after the scrap goes. */
export async function upload(ownerId: string, albumId: string, file: string): Promise<string> {
  const photoId = await send(ownerId, { $case: 'albumId', value: albumId }, file);
  const until = Date.now() + READY_WITHIN_MS;
  while (Date.now() < until) {
    const { photo } = await media.getPhoto({ photoId, viewerId: ownerId });
    if (photo && !photo.processing) return photoId;
    await wait(500);
  }
  throw new Error(`${file} was not ready in time`);
}
