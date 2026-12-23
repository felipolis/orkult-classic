import { EmailKind } from '@orkult/contracts/notifications';

type EmailLabel =
  | 'scrap'
  | 'friendRequest'
  | 'friendAccepted'
  | 'testimonial'
  | 'photoTag'
  | 'crush'
  | 'teaser'
  | 'events'
  | 'fan'
  | 'communityInvite';

const EMAIL_LABELS: Partial<Record<EmailKind, EmailLabel>> = {
  [EmailKind.EMAIL_KIND_SCRAP]: 'scrap',
  [EmailKind.EMAIL_KIND_FRIEND_REQUEST]: 'friendRequest',
  [EmailKind.EMAIL_KIND_FRIEND_ACCEPTED]: 'friendAccepted',
  [EmailKind.EMAIL_KIND_TESTIMONIAL]: 'testimonial',
  [EmailKind.EMAIL_KIND_PHOTO_TAG]: 'photoTag',
  [EmailKind.EMAIL_KIND_CRUSH]: 'crush',
  [EmailKind.EMAIL_KIND_TEASER]: 'teaser',
  [EmailKind.EMAIL_KIND_EVENTS]: 'events',
  [EmailKind.EMAIL_KIND_FAN]: 'fan',
  [EmailKind.EMAIL_KIND_COMMUNITY_INVITE]: 'communityInvite',
};

/** The line of a kind of e-mail on "notificações", by its key in the messages. */
export function emailLabelOf(kind: EmailKind): EmailLabel | undefined {
  return EMAIL_LABELS[kind];
}
