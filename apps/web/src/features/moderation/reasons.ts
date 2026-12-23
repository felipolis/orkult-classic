import { REASONS_OF } from '@orkult/contracts/moderation-rules';
import { ContentKind, Reason } from '@orkult/contracts/reports';

/** What can be reported from the page "denunciar abuso", by its name in the address. */
export const REPORTED_KINDS = {
  profile: ContentKind.CONTENT_KIND_PROFILE,
  community: ContentKind.CONTENT_KIND_COMMUNITY,
  photo: ContentKind.CONTENT_KIND_PHOTO,
  chat: ContentKind.CONTENT_KIND_CONVERSATION,
  app: ContentKind.CONTENT_KIND_APP,
} as const;

export type ReportedKind = keyof typeof REPORTED_KINDS;

export function reportedKindOf(name: string | undefined): ReportedKind | undefined {
  return Object.keys(REPORTED_KINDS).find((kind): kind is ReportedKind => kind === name);
}

export type ReasonKey =
  | 'fake'
  | 'nudity'
  | 'inappropriatePhoto'
  | 'illegal'
  | 'offensive'
  | 'impersonation'
  | 'childAbuse'
  | 'hate'
  | 'violence'
  | 'defamation'
  | 'spam'
  | 'harassment'
  | 'other';

/** The key of each reason in the messages. */
const KEYS: Partial<Record<Reason, ReasonKey>> = {
  [Reason.REASON_FAKE]: 'fake',
  [Reason.REASON_NUDITY]: 'nudity',
  [Reason.REASON_INAPPROPRIATE_PHOTO]: 'inappropriatePhoto',
  [Reason.REASON_ILLEGAL]: 'illegal',
  [Reason.REASON_OFFENSIVE]: 'offensive',
  [Reason.REASON_IMPERSONATION]: 'impersonation',
  [Reason.REASON_CHILD_ABUSE]: 'childAbuse',
  [Reason.REASON_HATE]: 'hate',
  [Reason.REASON_VIOLENCE]: 'violence',
  [Reason.REASON_DEFAMATION]: 'defamation',
  [Reason.REASON_SPAM]: 'spam',
  [Reason.REASON_HARASSMENT]: 'harassment',
  [Reason.REASON_OTHER]: 'other',
};

/** The reasons the form of this kind offers, in the order of the forms of the time. */
export function reasonsOf(kind: ReportedKind): { reason: Reason; key: ReasonKey }[] {
  return REASONS_OF[REPORTED_KINDS[kind]].flatMap((reason) => {
    const key = KEYS[reason];
    return key ? [{ reason, key }] : [];
  });
}
