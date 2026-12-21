import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { type DirectEvent, sendEvents } from '@orkult/service-kit';

/** Recados has no outbox: its events go straight to Kafka. */
@Injectable()
export class ScrapEvents implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly sender = sendEvents('scraps');

  async onApplicationBootstrap(): Promise<void> {
    await this.sender.warmUp(['scraps', REPORTS_TOPIC]);
  }

  send(event: DirectEvent): Promise<void> {
    return this.sender.send(event);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.sender.close();
  }
}
