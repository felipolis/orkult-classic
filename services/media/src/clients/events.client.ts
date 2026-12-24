import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import {
  type EventAccessResponse,
  type EventsServer,
  EventsService,
} from '@orkult/contracts/events';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/**
 * What Mídia asks Eventos about the album of an event: who sees it and who adds to it follow
 * the event, so there is one rule of privacy, the event's.
 */
@Injectable()
export class EventsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(EventsClient.name);
  private readonly settings = readSettings({ EVENTS_ADDRESS: z.string().min(1) });
  private readonly events = connectTo<EventsServer>(
    EventsService,
    this.settings.EVENTS_ADDRESS,
    DEADLINE_MS,
  );

  async access(userId: string, eventId: string): Promise<EventAccessResponse> {
    try {
      return await this.events.calls.eventAccess({ userId, eventId });
    } catch (error) {
      this.logger.warn(`Eventos did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Eventos did not answer' });
    }
  }

  /** Whether this person sees the event; without an answer, no. */
  async sees(userId: string, eventId: string): Promise<boolean> {
    return this.access(userId, eventId).then(
      ({ sees }) => sees,
      () => false,
    );
  }

  onApplicationShutdown(): void {
    this.events.close();
  }
}
