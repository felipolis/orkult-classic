import { EmailKind } from '@orkult/contracts/notifications';

import type { EmailKind as Email } from '../emails/texts.js';

/**
 * The e-mails one may turn off, in the order of the page, and whether a new account gets them:
 * of the kinds of 2008, only "amizade aprovada" came turned off. The others always go: the ones
 * about the account, and those to people outside Orkult, who have a link of their own instead.
 * Each choice turns off its own e-mail, or, for events, the three of them.
 */
export const EMAIL_CHOICES = [
  { kind: 'scrap', choice: EmailKind.EMAIL_KIND_SCRAP, wanted: true, emails: ['scrap'] },
  {
    kind: 'friendRequest',
    choice: EmailKind.EMAIL_KIND_FRIEND_REQUEST,
    wanted: true,
    emails: ['friendRequest'],
  },
  {
    kind: 'friendAccepted',
    choice: EmailKind.EMAIL_KIND_FRIEND_ACCEPTED,
    wanted: false,
    emails: ['friendAccepted'],
  },
  {
    kind: 'testimonial',
    choice: EmailKind.EMAIL_KIND_TESTIMONIAL,
    wanted: true,
    emails: ['testimonial'],
  },
  { kind: 'photoTag', choice: EmailKind.EMAIL_KIND_PHOTO_TAG, wanted: true, emails: ['photoTag'] },
  { kind: 'crushMatch', choice: EmailKind.EMAIL_KIND_CRUSH, wanted: true, emails: ['crushMatch'] },
  { kind: 'teaser', choice: EmailKind.EMAIL_KIND_TEASER, wanted: true, emails: ['teaser'] },
  {
    kind: 'events',
    choice: EmailKind.EMAIL_KIND_EVENTS,
    wanted: true,
    emails: ['eventInvite', 'eventChanged', 'eventCancelled'],
  },
] as const satisfies readonly {
  kind: string;
  choice: EmailKind;
  wanted: boolean;
  emails: readonly Email[];
}[];

export type ChosenKind = (typeof EMAIL_CHOICES)[number]['kind'];

/** The choice of this name, or the one that turns off this kind of e-mail. */
export function choiceOf(kind: string) {
  return EMAIL_CHOICES.find(
    (each) => each.kind === kind || (each.emails as readonly string[]).includes(kind),
  );
}

export function choiceByEnum(choice: EmailKind) {
  return EMAIL_CHOICES.find((each) => each.choice === choice);
}
