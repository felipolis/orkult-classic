import type { Notice } from '@orkult/contracts/messages';
import { NOTICE_KINDS, type NoticeKind } from '@orkult/contracts/notice-kinds';
import { communityLink } from '@/features/communities/links.ts';
import { eventLink } from '@/features/events/links.ts';
import { profileLink } from '@/features/people/names.ts';
import { photoLink } from '@/features/photos/links.ts';
import { scrapsLink } from '@/features/scraps/links.ts';
import { testimonialsLink } from '@/features/testimonials/links.ts';

/** The kind of a notice, by its key in the messages; undefined for one this site does not know. */
export function noticeKindOf(notice: Notice | undefined): NoticeKind | undefined {
  return NOTICE_KINDS.find((kind) => kind === notice?.kind);
}

/** Where a notice leads: to what it tells of. */
export function noticeLink(kind: NoticeKind, target: string, senderId: string): string {
  switch (kind) {
    case 'scrap':
      return scrapsLink();
    case 'friendRequest':
      return '/home';
    case 'testimonial':
      return testimonialsLink();
    case 'photoTag':
      return photoLink(target);
    case 'eventInvite':
    case 'eventChanged':
    case 'eventCancelled':
      return eventLink(target);
    case 'communityInvite':
      return communityLink(target);
    case 'friendAccepted':
    case 'crushMatch':
    case 'teaser':
    case 'fan':
      return profileLink(senderId);
  }
}
