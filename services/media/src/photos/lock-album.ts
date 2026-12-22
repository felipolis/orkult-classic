import type { PoolClient } from 'pg';

/**
 * Holds the album of a photo. Whoever changes both a photo and its album, even only its cover,
 * holds the album first: two of them taking the rows in opposite orders would block each other.
 */
export async function lockAlbum(
  transaction: PoolClient,
  photoId: string,
): Promise<{ id: string; ownerId: string } | undefined> {
  const { rows } = await transaction.query<{ id: string; ownerId: string }>(
    `SELECT a.id, a.owner_id::text AS "ownerId" FROM albums a JOIN photos p ON p.album_id = a.id
     WHERE p.id = $1 FOR UPDATE OF a`,
    [photoId],
  );
  return rows[0];
}
