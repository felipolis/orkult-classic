import 'server-only';
import { type Content, ContentKind } from '@orkult/contracts/reports';
import { readSettings } from '../server/settings.ts';

/** A page of the site, which lives at another address. */
export function siteLink(page: string): string {
  return new URL(page, readSettings().SITE_URL).href;
}

export function profileLink(userId: string): string {
  return siteLink(`/profile?uid=${userId}`);
}

/**
 * Where the content lives on the site, to see it as it is now; nothing for a chat, a message or
 * a friend request, which only the people in it see, or for what is gone.
 */
export function contentLink({ kind, id, authorId, placeId }: Content): string | undefined {
  switch (kind) {
    case ContentKind.CONTENT_KIND_PROFILE:
      return authorId ? profileLink(id) : undefined;
    case ContentKind.CONTENT_KIND_COMMUNITY:
      return siteLink(`/community?cmm=${id}`);
    case ContentKind.CONTENT_KIND_PHOTO:
      return siteLink(`/photo?pid=${id}`);
    case ContentKind.CONTENT_KIND_TOPIC:
      return siteLink(`/community/topic?tid=${id}`);
    case ContentKind.CONTENT_KIND_POLL:
      return siteLink(`/community/poll?pid=${id}`);
    case ContentKind.CONTENT_KIND_COMMUNITY_EVENT:
      return siteLink(`/community/event?eid=${id}`);
    case ContentKind.CONTENT_KIND_SCRAP:
      return placeId ? siteLink(`/scraps?uid=${placeId}`) : undefined;
    case ContentKind.CONTENT_KIND_APP:
      return siteLink(`/app/info?id=${id}`);
    default:
      return undefined;
  }
}
