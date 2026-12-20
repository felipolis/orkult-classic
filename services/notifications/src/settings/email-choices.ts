import { EmailKind } from '@orkult/contracts/notifications';

/**
 * The e-mails one may turn off, in the order of the page, and whether a new account gets them:
 * of the kinds of 2008, only "amizade aprovada" came turned off. The others always go: the ones
 * about the account, and those to people outside Orkult, who have a link of their own instead.
 */
export const EMAIL_CHOICES = [
  { kind: 'scrap', choice: EmailKind.EMAIL_KIND_SCRAP, wanted: true },
  { kind: 'friendRequest', choice: EmailKind.EMAIL_KIND_FRIEND_REQUEST, wanted: true },
  { kind: 'friendAccepted', choice: EmailKind.EMAIL_KIND_FRIEND_ACCEPTED, wanted: false },
  { kind: 'testimonial', choice: EmailKind.EMAIL_KIND_TESTIMONIAL, wanted: true },
  { kind: 'photoTag', choice: EmailKind.EMAIL_KIND_PHOTO_TAG, wanted: true },
  { kind: 'crushMatch', choice: EmailKind.EMAIL_KIND_CRUSH, wanted: true },
  { kind: 'teaser', choice: EmailKind.EMAIL_KIND_TEASER, wanted: true },
] as const;

export type ChosenKind = (typeof EMAIL_CHOICES)[number]['kind'];

export function choiceOf(kind: string) {
  return EMAIL_CHOICES.find((each) => each.kind === kind);
}

export function choiceByEnum(choice: EmailKind) {
  return EMAIL_CHOICES.find((each) => each.choice === choice);
}
