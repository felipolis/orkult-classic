import { type Content, ContentKind, type ConversationLine } from '@orkult/contracts/reports';

/** The kinds whose id is made of the ids of people. */
export const NAMED_BY_PEOPLE: readonly ContentKind[] = [
  ContentKind.CONTENT_KIND_PROFILE,
  ContentKind.CONTENT_KIND_CONVERSATION,
  ContentKind.CONTENT_KIND_FRIEND_REQUEST,
];

/**
 * The content of a report whose reporter left before it came, without their id. Nobody else can
 * report that conversation or request, so it needs no id to be found again by: it takes the given one.
 */
export function withoutReporter(content: Content, reporterId: string, id: string): Content {
  switch (content.kind) {
    case ContentKind.CONTENT_KIND_CONVERSATION:
    case ContentKind.CONTENT_KIND_FRIEND_REQUEST:
      return { ...content, id: `gone:${id}` };
    // The place of a scrap is the owner of the page.
    case ContentKind.CONTENT_KIND_SCRAP:
      return content.placeId === reporterId ? { ...content, placeId: '' } : content;
    default:
      return content;
  }
}

export function linesWithout(lines: ConversationLine[], userId: string): ConversationLine[] {
  return lines.map((line) => (line.authorId === userId ? { ...line, authorId: '' } : line));
}
