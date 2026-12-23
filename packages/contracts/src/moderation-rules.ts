/* Nothing here imports a gRPC service: the browser reads these rules too. */
import { ContentKind, Reason } from './generated/orkult/moderation/v1/reports.js';

/**
 * The reasons each report form offers, in the order of the 2008 forms. Profile and community
 * follow the form of the time; a photo takes the photo reasons of the profile form.
 */
export const REASONS_OF: Record<ReportableKind, readonly Reason[]> = {
  [ContentKind.CONTENT_KIND_PROFILE]: [
    Reason.REASON_FAKE,
    Reason.REASON_NUDITY,
    Reason.REASON_INAPPROPRIATE_PHOTO,
    Reason.REASON_ILLEGAL,
    Reason.REASON_OFFENSIVE,
    Reason.REASON_IMPERSONATION,
    Reason.REASON_CHILD_ABUSE,
    Reason.REASON_HATE,
    Reason.REASON_VIOLENCE,
    Reason.REASON_OTHER,
  ],
  [ContentKind.CONTENT_KIND_COMMUNITY]: [
    Reason.REASON_DEFAMATION,
    Reason.REASON_NUDITY,
    Reason.REASON_INAPPROPRIATE_PHOTO,
    Reason.REASON_ILLEGAL,
    Reason.REASON_CHILD_ABUSE,
    Reason.REASON_HATE,
    Reason.REASON_VIOLENCE,
    Reason.REASON_OTHER,
  ],
  [ContentKind.CONTENT_KIND_PHOTO]: [
    Reason.REASON_NUDITY,
    Reason.REASON_INAPPROPRIATE_PHOTO,
    Reason.REASON_ILLEGAL,
    Reason.REASON_CHILD_ABUSE,
    Reason.REASON_HATE,
    Reason.REASON_VIOLENCE,
    Reason.REASON_OTHER,
  ],
  [ContentKind.CONTENT_KIND_SCRAP]: [Reason.REASON_SPAM],
  [ContentKind.CONTENT_KIND_TOPIC]: [Reason.REASON_SPAM],
  [ContentKind.CONTENT_KIND_POLL]: [Reason.REASON_SPAM],
  [ContentKind.CONTENT_KIND_COMMUNITY_EVENT]: [Reason.REASON_SPAM],
  [ContentKind.CONTENT_KIND_MESSAGE]: [Reason.REASON_SPAM],
  [ContentKind.CONTENT_KIND_FRIEND_REQUEST]: [Reason.REASON_SPAM],
  [ContentKind.CONTENT_KIND_CONVERSATION]: [
    Reason.REASON_HARASSMENT,
    Reason.REASON_OFFENSIVE,
    Reason.REASON_SPAM,
    Reason.REASON_OTHER,
  ],
  // The 2008 form of "denunciar app" was never seen: the reasons of a community, and spam.
  [ContentKind.CONTENT_KIND_APP]: [
    Reason.REASON_NUDITY,
    Reason.REASON_ILLEGAL,
    Reason.REASON_CHILD_ABUSE,
    Reason.REASON_HATE,
    Reason.REASON_VIOLENCE,
    Reason.REASON_SPAM,
    Reason.REASON_OTHER,
  ],
};

export type ReportableKind = Exclude<
  ContentKind,
  ContentKind.CONTENT_KIND_UNSPECIFIED | ContentKind.UNRECOGNIZED
>;

/** Reported for one of these, a case goes before all the others. */
export const ILLEGAL_REASONS: readonly Reason[] = [
  Reason.REASON_CHILD_ABUSE,
  Reason.REASON_ILLEGAL,
];

/** Reports counted per person per day; past it they are thanked and not counted. */
export const REPORTS_PER_DAY = 30;
/** Reports a case shows the staff, the newest: a thousand say no more than these. */
export const REPORTS_SHOWN = 100;
export const MAX_REPORT_DETAILS_LENGTH = 1000;
/** Someone pretending to be another person is answered within this, as Orkut promised in 2008. */
export const IMPERSONATION_WORKING_DAYS = 15;
/** The lines of a chat that go with its report. */
export const REPORTED_CHAT_LINES = 20;
/** The side of the small copy of a picture kept with a case. */
export const EVIDENCE_IMAGE_SIDE = 400;

/** The topic every service announces its reports on. */
export const REPORTS_TOPIC = 'reports';

/** The key of a content on "reports" and "moderation": what happens to one stays in order. */
export function contentKey(kind: ContentKind, id: string): string {
  return `${kind}:${id}`;
}
