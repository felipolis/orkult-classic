import { Injectable } from '@nestjs/common';
import { contentKey, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { ContentKind, Report } from '@orkult/contracts/reports';
import { spamReport } from '@orkult/contracts/spam-report';
import { LiveNotices, uuidFrom } from '@orkult/service-kit';
import { MessageEvents } from '../writing/message-events.js';
import { MessageStore } from '../writing/message-store.js';

/** "denunciar spam" on what came to the inbox: to the "spam" folder, and to the staff. */
@Injectable()
export class SpamService {
  constructor(
    private readonly store: MessageStore,
    private readonly events: MessageEvents,
    private readonly live: LiveNotices,
  ) {}

  /**
   * The report goes first: if Kafka cannot keep it, nothing moves and the owner tries again. Its
   * id is made from the message and the owner, so a second try is the same report.
   */
  async report(ownerId: string, messageIds: string[]): Promise<number> {
    const done = await Promise.all(
      [...new Set(messageIds)].map(async (messageId) => {
        const line = await this.store.line(ownerId, 'inbox', messageId);
        // A notice of Orkult itself is nobody's spam, nor is what one wrote to oneself.
        if (!line || line.notice || line.senderId === ownerId) return false;
        await this.events.send({
          topic: REPORTS_TOPIC,
          key: contentKey(ContentKind.CONTENT_KIND_MESSAGE, messageId),
          id: uuidFrom(`${ownerId}:${messageId}`),
          payload: Report.encode(
            spamReport({
              kind: ContentKind.CONTENT_KIND_MESSAGE,
              id: line.messageId,
              authorId: line.senderId,
              reporterId: ownerId,
              title: line.subject,
              text: line.body,
            }),
          ).finish(),
        });
        return this.store.move(ownerId, 'inbox', 'spam', messageId);
      }),
    );
    const reported = done.filter(Boolean).length;
    if (reported > 0) await this.live.tell(ownerId, { changed: 'messages' });
    return reported;
  }
}
