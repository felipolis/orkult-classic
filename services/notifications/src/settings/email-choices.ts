import { EmailKind } from '@orkult/contracts/notifications';

import type { EmailKind as Email } from '../emails/texts.js';

/**
 * The notices one may turn off, in the order of the page, and whether a new account gets them by
 * e-mail and as a message. By e-mail, "amizade aprovada", a new fan and an invitation to a
 * community start turned off; the last two come as a message instead. The others always go: the ones
 * about the account, and those to people outside Orkult, who have a link of their own instead.
 * Each choice turns off its own e-mail, or, for events, the three of them.
 */
export const EMAIL_CHOICES = [
  {
    kind: 'scrap',
    choice: EmailKind.EMAIL_KIND_SCRAP,
    wanted: true,
    byMessage: false,
    emails: ['scrap'],
  },
  {
    kind: 'friendRequest',
    choice: EmailKind.EMAIL_KIND_FRIEND_REQUEST,
    wanted: true,
    byMessage: false,
    emails: ['friendRequest'],
  },
  {
    kind: 'friendAccepted',
    choice: EmailKind.EMAIL_KIND_FRIEND_ACCEPTED,
    wanted: false,
    byMessage: false,
    emails: ['friendAccepted'],
  },
  {
    kind: 'testimonial',
    choice: EmailKind.EMAIL_KIND_TESTIMONIAL,
    wanted: true,
    byMessage: false,
    emails: ['testimonial'],
  },
  {
    kind: 'photoTag',
    choice: EmailKind.EMAIL_KIND_PHOTO_TAG,
    wanted: true,
    byMessage: false,
    emails: ['photoTag'],
  },
  {
    kind: 'crushMatch',
    choice: EmailKind.EMAIL_KIND_CRUSH,
    wanted: true,
    byMessage: false,
    emails: ['crushMatch'],
  },
  {
    kind: 'teaser',
    choice: EmailKind.EMAIL_KIND_TEASER,
    wanted: true,
    byMessage: false,
    emails: ['teaser'],
  },
  {
    kind: 'events',
    choice: EmailKind.EMAIL_KIND_EVENTS,
    wanted: true,
    byMessage: false,
    emails: ['eventInvite', 'eventChanged', 'eventCancelled'],
  },
  // "you'll receive a message" (Help 11766).
  {
    kind: 'fan',
    choice: EmailKind.EMAIL_KIND_FAN,
    wanted: false,
    byMessage: true,
    emails: ['fan'],
  },
  // "You receive a message when you're invited to join a community" (blog, 11 October 2007).
  {
    kind: 'communityInvite',
    choice: EmailKind.EMAIL_KIND_COMMUNITY_INVITE,
    wanted: false,
    byMessage: true,
    emails: ['communityInvite'],
  },
] as const satisfies readonly {
  kind: string;
  choice: EmailKind;
  wanted: boolean;
  byMessage: boolean;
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
