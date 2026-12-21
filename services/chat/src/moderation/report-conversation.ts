import { randomUUIDv7 } from 'node:crypto';
import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { contentKey, REPORTED_CHAT_LINES, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { ContentKind, type Reason, Report } from '@orkult/contracts/reports';
import { refuse, sendEvents } from '@orkult/service-kit';
import { conversationOf } from '../ids.js';
import { LineStore } from '../lines/line-store.js';

/**
 * "denunciar" in a chat window: the report and the last lines go to the staff. Bate-papo has no
 * outbox: the report goes straight to Kafka, or the reporter is told to try again.
 */
@Injectable()
export class ReportConversation implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly sender = sendEvents('chat');

  constructor(private readonly store: LineStore) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.sender.warmUp([REPORTS_TOPIC]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.sender.close();
  }

  /** Only when the one reported wrote something in the lines the staff will read. */
  async report(
    reporterId: string,
    withId: string,
    reason: Reason,
    details: string,
  ): Promise<boolean> {
    if (reporterId === withId) refuse('Nobody chats with themselves');
    const conversationId = conversationOf(reporterId, withId);
    const last = await this.store.lastNumber(conversationId);
    if (last === undefined) return false;
    const lines = (
      await this.store.before(conversationId, last + 1n, REPORTED_CHAT_LINES)
    ).reverse();
    if (!lines.some(({ authorId }) => authorId === withId)) return false;

    // One case for each side: when both report each other, the staff judge each apart.
    const content = {
      kind: ContentKind.CONTENT_KIND_CONVERSATION,
      id: `${conversationId}/${withId}`,
      authorId: withId,
      placeId: '',
    };
    const report: Report = {
      content,
      reporterId,
      reason,
      details,
      evidence: {
        title: '',
        text: '',
        image: Buffer.alloc(0),
        lines: lines.map(({ authorId, text, sentAt }) => ({ authorId, text, saidAt: sentAt })),
      },
      genuineProfileId: '',
    };
    // Each report is its own: Moderação counts one reporter once in a case.
    await this.sender.send({
      topic: REPORTS_TOPIC,
      key: contentKey(content.kind, content.id),
      id: randomUUIDv7(),
      payload: Report.encode(report).finish(),
    });
    return true;
  }
}
