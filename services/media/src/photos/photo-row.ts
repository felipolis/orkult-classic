import type { Photo } from '@orkult/contracts/media';
import type { FileStore } from '../files/file-store.js';

export type PhotoRow = {
  id: string;
  albumId: string;
  ownerId: string;
  position: number;
  caption: string;
  state: 'waiting' | 'received' | 'ready' | 'rejected';
  width: number | null;
  height: number | null;
  addedAt: Date;
  unsafe: boolean;
};

export const PHOTO_COLUMNS = `p.id, p.album_id AS "albumId", p.owner_id::text AS "ownerId",
  p.position, p.caption, p.state, p.width, p.height, p.added_at AS "addedAt", p.unsafe`;

/** A photo as the site shows it: the files only once the worker made them. */
export async function presentPhoto(row: PhotoRow, files: FileStore): Promise<Photo> {
  const ready = row.state === 'ready';
  return {
    id: row.id,
    albumId: row.albumId,
    ownerId: row.ownerId,
    caption: row.caption,
    processing: !ready,
    width: row.width ?? 0,
    height: row.height ?? 0,
    addedAt: row.addedAt.getTime(),
    unsafe: row.unsafe,
    ...(ready ? { files: await files.files(row.id) } : {}),
  };
}
