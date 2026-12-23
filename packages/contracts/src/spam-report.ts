import {
  type Content,
  type ContentKind,
  Reason,
  type Report,
} from './generated/orkult/moderation/v1/reports.js';

type Reported = Pick<Content, 'id' | 'authorId'> & {
  kind: ContentKind;
  placeId?: string;
  reporterId: string;
  title?: string;
  text: string;
};

/** What "denunciar spam" sends the staff about a scrap, a message or a friend request. */
export function spamReport({
  kind,
  id,
  placeId = '',
  authorId,
  reporterId,
  title = '',
  text,
}: Reported): Report {
  return {
    content: { kind, id, authorId, placeId },
    reporterId,
    reason: Reason.REASON_SPAM,
    details: '',
    evidence: { title, text, image: Buffer.alloc(0), lines: [] },
    genuineProfileId: '',
  };
}
