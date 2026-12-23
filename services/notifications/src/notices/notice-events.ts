import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { NoticeSent } from '@orkult/contracts/messages-events';
import { sendEvents } from '@orkult/service-kit';

const TOPIC = 'messages.notices';

/** The notices on their way to Mensagens, straight to Kafka. */
@Injectable()
export class NoticeEvents implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly sender = sendEvents('notifications');

  async onApplicationBootstrap(): Promise<void> {
    await this.sender.warmUp([TOPIC]);
  }

  /** Throws when Kafka did not keep it: the event that caused it is then read again. */
  send(notice: NoticeSent): Promise<void> {
    return this.sender.send({
      topic: TOPIC,
      key: notice.recipientId,
      id: notice.messageId,
      payload: NoticeSent.encode(notice).finish(),
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.sender.close();
  }
}
