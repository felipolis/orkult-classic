import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type DirectEvent, sendEvents } from '@orkult/service-kit';

/** Mensagens has no outbox: its events go straight to Kafka. */
@Injectable()
export class MessageEvents implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly sender = sendEvents('messages');

  async onApplicationBootstrap(): Promise<void> {
    await this.sender.warmUp(['messages']);
  }

  send(event: DirectEvent): Promise<void> {
    return this.sender.send(event);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.sender.close();
  }
}
