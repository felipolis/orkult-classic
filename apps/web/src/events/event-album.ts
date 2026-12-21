import 'server-only';
import type { Album } from '@orkult/contracts/media';
import { events } from '../server/events.ts';

/** The event an album of photos belongs to, as the viewer sees it; none for other albums. */
export async function eventOfAlbum(album: Pick<Album, 'eventId'>, viewerId: string | undefined) {
  if (!album.eventId || !viewerId) return undefined;
  const { event, mayAddPhotos } = await events().getEvent({
    viewerId,
    eventId: album.eventId,
    opened: false,
  });
  return event && { id: event.id, title: event.title, ownerId: event.ownerId, mayAddPhotos };
}
