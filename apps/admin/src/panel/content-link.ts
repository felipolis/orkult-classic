import { type Content, ContentKind } from '@orkult/contracts/reports';

/**
 * Where the content lives on the site, to see it as it is now; nothing for a chat, which only
 * the two people see, or for what is gone.
 */
export function contentLink({ kind, id, authorId, placeId }: Content): string | undefined {
  switch (kind) {
    case ContentKind.CONTENT_KIND_PROFILE:
      return authorId ? `/profile?uid=${id}` : undefined;
    case ContentKind.CONTENT_KIND_COMMUNITY:
      return `/community?cmm=${id}`;
    case ContentKind.CONTENT_KIND_PHOTO:
      return `/photo?pid=${id}`;
    case ContentKind.CONTENT_KIND_TOPIC:
      return `/community/topic?tid=${id}`;
    case ContentKind.CONTENT_KIND_SCRAP:
      return placeId ? `/scraps?uid=${placeId}` : undefined;
    case ContentKind.CONTENT_KIND_APP:
      return `/app/info?id=${id}`;
    default:
      return undefined;
  }
}
