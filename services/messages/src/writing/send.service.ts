import { createHash } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { MAX_MESSAGE_LENGTH, MAX_SUBJECT_LENGTH } from '@orkult/contracts/message-rules';
import {
  SendDenial,
  type SendMessageRequest,
  type SendMessageResponse,
} from '@orkult/contracts/messages';
import { MessagesEvent } from '@orkult/contracts/messages-events';
import { Cassandra, EventNotSafe } from '@orkult/service-kit';
import { PeopleClient } from '../clients/people.client.js';
import { newMessageId, person, sentAt, uuid } from '../ids.js';
import { HourlyLimit } from './hourly-limit.js';
import { MessageEvents } from './message-events.js';
import { type Letter, MessageStore } from './message-store.js';

export type Send = Required<
  Pick<SendMessageRequest, 'senderId' | 'sendKey' | 'subject' | 'body'>
> & {
  to: NonNullable<SendMessageRequest['to']>;
};

type Addressed = { ids: string[]; communityId?: string } | SendDenial;

/**
 * Sends a message. The event goes to Kafka before anything is written, and the message counts as
 * sent only once Kafka has it: from then on, Mensagens itself finishes the writing if it falls.
 * The sender's copy is written before the answer; the others follow from the event, a moment
 * later, the same way whether one person, a group or a community is written to.
 */
@Injectable()
export class SendService {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly people: PeopleClient,
    private readonly limit: HourlyLimit,
    private readonly events: MessageEvents,
    private readonly store: MessageStore,
  ) {}

  async send(request: Send): Promise<SendMessageResponse> {
    const { subject, body } = request;
    if (!body) return denied(SendDenial.SEND_DENIAL_EMPTY);
    if (subject.length > MAX_SUBJECT_LENGTH || body.length > MAX_MESSAGE_LENGTH) {
      return denied(SendDenial.SEND_DENIAL_TOO_LONG);
    }

    const addressed = await this.addressed(request);
    if (typeof addressed !== 'object') return denied(addressed);
    const withProfiles = await this.people.withProfiles([request.senderId, ...addressed.ids]);
    if (!withProfiles.has(request.senderId)) return denied(SendDenial.SEND_DENIAL_NO_PROFILE);
    const addressedIds = addressed.ids.filter((id) => withProfiles.has(id));
    if (addressedIds.length === 0) {
      return denied(
        request.to.$case === 'personId'
          ? SendDenial.SEND_DENIAL_NO_PROFILE
          : SendDenial.SEND_DENIAL_NOBODY,
      );
    }
    // Whoever ignores the sender gets nothing, and the sender is never told.
    const ignoring = await this.people.whoIgnores(request.senderId, addressedIds);

    const { messageId, fresh } = await this.reserve(request);
    const letter: Letter = {
      messageId,
      senderId: request.senderId,
      addressedIds,
      recipientIds: addressedIds.filter((id) => !ignoring.has(id)),
      ...(addressed.communityId ? { communityId: addressed.communityId } : {}),
      subject,
      body,
    };
    if (!fresh && (await this.store.wasSent(request.senderId, messageId))) {
      // The first try may still be writing: the answer waits for the copy all the same.
      await this.store.deliverToSender(letter);
      return { outcome: { $case: 'sent', value: messageId } };
    }
    // A double click, or a try again, is still the same message: it waits or goes like the first.
    const wait = await this.limit.countOrWait(request.senderId, messageId);
    if (wait > 0) return { outcome: { $case: 'waitSeconds', value: wait } };

    await this.announce(letter);
    // The same work whoever it goes to, so the time of the answer never tells who ignores.
    await this.store.deliverToSender(letter);
    return { outcome: { $case: 'sent', value: messageId } };
  }

  /** Whom the sender wrote to, before anyone is left out. */
  private async addressed({ senderId, to }: Send): Promise<Addressed> {
    switch (to.$case) {
      case 'personId':
        return to.value === senderId ? SendDenial.SEND_DENIAL_NOBODY : { ids: [to.value] };
      case 'groupId':
        return { ids: await this.people.groupMembers(senderId, to.value) };
      case 'communityId': {
        const outcome = await this.people.communityMembers(to.value, senderId);
        if (outcome?.$case !== 'recipients') return SendDenial.SEND_DENIAL_COMMUNITY;
        return { ids: outcome.value.userIds, communityId: to.value };
      }
    }
  }

  /**
   * The id this send gets, kept with its key for as long as the site may try again: a second
   * try, or a double click, finds the same id instead of making another message. A key belongs
   * to one message: used for other people or another text, it is refused.
   */
  private async reserve(request: Send): Promise<{ messageId: string; fresh: boolean }> {
    const messageId = newMessageId();
    const asked = hashOf(request);
    const result = await this.cassandra.client.execute(
      `INSERT INTO send_keys (sender_id, send_key, message_id, request)
       VALUES (?, ?, ?, ?) IF NOT EXISTS`,
      [person(request.senderId), uuid(request.sendKey), uuid(messageId), asked],
    );
    if (result.wasApplied()) return { messageId, fresh: true };
    const kept = result.first();
    if (!asked.equals(kept.get('request'))) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: 'This send key was used for another message',
      });
    }
    return { messageId: kept.get('message_id').toString(), fresh: false };
  }

  private async announce(letter: Letter): Promise<void> {
    const event = MessagesEvent.encode({
      event: {
        $case: 'sent',
        value: {
          messageId: letter.messageId,
          senderId: letter.senderId,
          addressedIds: letter.addressedIds,
          recipientIds: letter.recipientIds,
          ...(letter.communityId ? { communityId: letter.communityId } : {}),
          subject: letter.subject,
          body: letter.body,
          sentAt: sentAt(letter.messageId),
        },
      },
    }).finish();
    try {
      await this.events.send({
        topic: 'messages',
        key: letter.senderId,
        id: letter.messageId,
        payload: event,
      });
    } catch (error) {
      if (!(error instanceof EventNotSafe)) throw error;
      throw new RpcException({ code: status.UNAVAILABLE, message: 'The message is not safe yet' });
    }
  }
}

/** What a key stands for: whom the message goes to, the subject and the text. */
function hashOf({ to, subject, body }: Send): Buffer {
  return createHash('sha256')
    .update(JSON.stringify([to.$case, to.value, subject, body]))
    .digest();
}

function denied(denial: SendDenial): SendMessageResponse {
  return { outcome: { $case: 'denial', value: denial } };
}
