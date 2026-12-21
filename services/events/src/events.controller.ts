import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import type { Calls } from '@orkult/contracts/calls';
import { MAX_INVITED_AT_ONCE } from '@orkult/contracts/event-rules';
import {
  type AnswerRequest,
  type AnswerResponse,
  type CancelEventRequest,
  type CancelEventResponse,
  type CreateEventRequest,
  type CreateEventResponse,
  type EditEventRequest,
  type EditEventResponse,
  type EventAccessRequest,
  type EventAccessResponse,
  type EventsBoxRequest,
  type EventsBoxResponse,
  type EventsServer,
  type GetEventRequest,
  type GetEventResponse,
  type InviteGuestsRequest,
  type InviteGuestsResponse,
  type JoinRequest,
  type JoinResponse,
  type ListWeekRequest,
  type ListWeekResponse,
} from '@orkult/contracts/events';
import { check, databaseId, refuse } from '@orkult/service-kit';
import { z } from 'zod';
import { isRealDay } from './events/draft.js';
import { ANSWER_NAMES } from './events/event-row.js';
import { EventsService } from './events/events.service.js';
import { GuestsService } from './guests/guests.service.js';

/** A little too long is told to the person; far too long is not a page of ours. */
const typed = (most: number) => z.string().max(most);
const draft = z.object({
  title: typed(1_000),
  privacy: z.number(),
  date: typed(20),
  time: typed(10),
  timeZone: typed(100),
  address: typed(2_000),
  details: typed(10_000),
});
const ids = z.array(databaseId).max(MAX_INVITED_AT_ONCE);
const createRequest = z.object({ ownerId: databaseId, draft, guestIds: ids });
const editRequest = z.object({ ownerId: databaseId, eventId: z.uuid(), draft });
const ownerRequest = z.object({ ownerId: databaseId, eventId: z.uuid() });
const viewerRequest = z.object({ viewerId: databaseId, eventId: z.uuid() });
const inviteRequest = ownerRequest.extend({ userIds: ids });
const userRequest = z.object({ userId: databaseId, eventId: z.uuid() });
const answerRequest = userRequest.extend({ answer: z.number() });
const weekRequest = z.object({
  viewerId: databaseId,
  personId: databaseId,
  from: z.string().refine(isRealDay),
});
const boxRequest = z.object({ userId: databaseId });

@Controller()
export class EventsController implements Calls<EventsServer> {
  constructor(
    private readonly events: EventsService,
    private readonly guests: GuestsService,
  ) {}

  @GrpcMethod('Events', 'createEvent')
  async createEvent(request: CreateEventRequest): Promise<CreateEventResponse> {
    const { ownerId, draft, guestIds } = check(createRequest, request);
    const made = await this.events.create(ownerId, draft, guestIds);
    return typeof made === 'string'
      ? { outcome: { $case: 'eventId', value: made } }
      : { outcome: { $case: 'denial', value: made } };
  }

  @GrpcMethod('Events', 'editEvent')
  async editEvent(request: EditEventRequest): Promise<EditEventResponse> {
    const { ownerId, eventId, draft } = check(editRequest, request);
    return this.events.edit(ownerId, eventId, draft);
  }

  @GrpcMethod('Events', 'cancelEvent')
  async cancelEvent(request: CancelEventRequest): Promise<CancelEventResponse> {
    const { ownerId, eventId } = check(ownerRequest, request);
    return { cancelled: await this.events.cancel(ownerId, eventId) };
  }

  @GrpcMethod('Events', 'getEvent')
  async getEvent(request: GetEventRequest): Promise<GetEventResponse> {
    const { viewerId, eventId } = check(viewerRequest, request);
    return this.events.get(viewerId, eventId, request.opened);
  }

  @GrpcMethod('Events', 'inviteGuests')
  async inviteGuests(request: InviteGuestsRequest): Promise<InviteGuestsResponse> {
    const { ownerId, eventId, userIds } = check(inviteRequest, request);
    return this.guests.invite(ownerId, eventId, userIds);
  }

  @GrpcMethod('Events', 'answer')
  async answer(request: AnswerRequest): Promise<AnswerResponse> {
    const { userId, eventId, answer } = check(answerRequest, request);
    const name = ANSWER_NAMES.get(answer);
    if (!name || name === 'none') refuse('no such answer');
    return { answered: await this.guests.answer(userId, eventId, name) };
  }

  @GrpcMethod('Events', 'join')
  async join(request: JoinRequest): Promise<JoinResponse> {
    const { userId, eventId } = check(userRequest, request);
    return { joined: await this.guests.join(userId, eventId) };
  }

  @GrpcMethod('Events', 'listWeek')
  async listWeek(request: ListWeekRequest): Promise<ListWeekResponse> {
    const { viewerId, personId, from } = check(weekRequest, request);
    return { events: await this.events.week(viewerId, personId, from) };
  }

  @GrpcMethod('Events', 'eventsBox')
  async eventsBox(request: EventsBoxRequest): Promise<EventsBoxResponse> {
    const { userId } = check(boxRequest, request);
    return { news: await this.events.box(userId) };
  }

  @GrpcMethod('Events', 'eventAccess')
  async eventAccess(request: EventAccessRequest): Promise<EventAccessResponse> {
    const { userId, eventId } = check(userRequest, request);
    return this.events.access(userId, eventId);
  }
}
