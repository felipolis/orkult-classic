import type { types } from 'cassandra-driver';

/** A scrap as its tables keep it. */
export type ScrapRow = {
  scrapId: string;
  ownerId: string;
  authorId: string;
  rootId: string;
  text: string;
  rich: boolean;
  hidden: boolean;
  /** A photo of the author's album of scraps, shown under the text. */
  photoId?: string;
};

/** Reads a row of by_owner or by_thread, which keep the same columns. */
export function scrapRow(row: types.Row): ScrapRow {
  return {
    scrapId: row.get('scrap_id').toString(),
    ownerId: row.get('owner_id').toString(),
    authorId: row.get('author_id').toString(),
    rootId: row.get('root_id').toString(),
    text: row.get('text'),
    rich: row.get('rich') === true,
    hidden: row.get('hidden') === true,
    ...(row.get('photo_id') ? { photoId: row.get('photo_id').toString() } : {}),
  };
}

/** Only the author sees a scrap written to someone who ignores them. */
export function visibleTo(viewerId: string) {
  return (row: ScrapRow) => !row.hidden || row.authorId === viewerId;
}
