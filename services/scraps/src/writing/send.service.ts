import { createHash } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { reaches } from '@orkult/contracts/reach-rules';
import {
  SendDenial,
  type SendScrapRequest,
  type SendScrapResponse,
} from '@orkult/contracts/scraps';
import { ScrapsEvent } from '@orkult/contracts/scraps-events';
import { hasHtml } from '@orkult/formatting';
import { Cassandra, EventNotSafe } from '@orkult/service-kit';
import { MediaClient } from '../clients/media.client.js';
import { PeopleClient } from '../clients/people.client.js';
import { PrivacyService } from '../privacy/privacy.service.js';
import { newScrapId, person, scrap, sentAt } from '../scraps/ids.js';
import { present } from '../scraps/present.js';
import { type ScrapRow, scrapRow } from '../scraps/scrap-row.js';
import { InARow } from './in-a-row.js';
import { ScrapEvents } from './scrap-events.js';
import { ScrapStore } from './scrap-store.js';

type Send = Required<Pick<SendScrapRequest, 'authorId' | 'ownerId' | 'text' | 'sendKey'>> & {
  replyTo?: string;
  photoId?: string;
};

/**
 * Leaves a scrap. The event goes to Kafka before anything is written, and the scrap counts as
 * sent only once Kafka has it: from then on, Recados itself finishes the writing if it falls.
 */
@Injectable()
export class SendService {
  constructor(
    private readonly cassandra: Cassandra,
    private readonly people: PeopleClient,
    private readonly privacy: PrivacyService,
    private readonly media: MediaClient,
    private readonly inARow: InARow,
    private readonly events: ScrapEvents,
    private readonly store: ScrapStore,
  ) {}

  async send(request: Send): Promise<SendScrapResponse> {
    const { authorId, ownerId, text, photoId } = request;
    if (!(await this.people.bothHaveProfiles(authorId, ownerId))) {
      return denied(SendDenial.SEND_DENIAL_NO_PROFILE);
    }
    const between = await this.people.between(authorId, ownerId);
    if (!reaches((await this.privacy.of(ownerId)).writers, between.relation))
      return denied(SendDenial.SEND_DENIAL_NOT_ALLOWED);
    if (hasHtml(text) && !between.close)
      return denied(SendDenial.SEND_DENIAL_RICH_ONLY_FOR_FRIENDS);
    // Claimed again by a second try of the same scrap, it is still the author's.
    if (photoId && !(await this.media.claimPhoto(authorId, photoId))) {
      return denied(SendDenial.SEND_DENIAL_NO_PHOTO);
    }

    const kept = await this.reserve(request);
    const stored = kept.fresh ? undefined : await this.find(ownerId, kept.scrapId);
    if (!stored) {
      // A double click, or a try again, is still the same scrap: it waits or goes like the first.
      const wait = await this.inARow.countOrWait(authorId, ownerId, kept.scrapId);
      if (wait > 0) return { outcome: { $case: 'waitSeconds', value: wait } };
    }

    const row: ScrapRow = {
      scrapId: kept.scrapId,
      ownerId,
      authorId,
      rootId: kept.rootId,
      text,
      rich: between.close,
      hidden: between.ownerIgnoresAuthor,
      ...(photoId ? { photoId } : {}),
    };
    if (!stored) {
      await this.announce(row);
      await this.store.store(row);
    }
    return {
      outcome: {
        $case: 'scrap',
        value: present(stored ?? row, authorId, row.rootId !== row.scrapId),
      },
    };
  }

  /**
   * The id this send gets, kept with its key for as long as the site may try again: a second
   * try, or a double click, finds the same id instead of making another scrap. A key belongs
   * to one scrap: used for another page or another text, it is refused.
   */
  private async reserve(
    request: Send,
  ): Promise<{ scrapId: string; rootId: string; fresh: boolean }> {
    const scrapId = newScrapId();
    const rootId = (await this.rootOf(request)) ?? scrapId;
    const asked = hashOf(request);
    const result = await this.cassandra.client.execute(
      `INSERT INTO send_keys (author_id, send_key, scrap_id, root_id, request)
       VALUES (?, ?, ?, ?, ?) IF NOT EXISTS`,
      [person(request.authorId), scrap(request.sendKey), scrap(scrapId), scrap(rootId), asked],
    );
    if (result.wasApplied()) return { scrapId, rootId, fresh: true };
    const kept = result.first();
    if (!asked.equals(kept.get('request'))) {
      throw new RpcException({
        code: status.INVALID_ARGUMENT,
        message: 'This send key was used for another scrap',
      });
    }
    return {
      scrapId: kept.get('scrap_id').toString(),
      rootId: kept.get('root_id').toString(),
      fresh: false,
    };
  }

  /**
   * An answer goes to the other person's page and hangs from the scrap that opened the
   * conversation. Only a scrap that person wrote on the author's own page can be answered.
   */
  private async rootOf({ authorId, ownerId, replyTo }: Send): Promise<string | undefined> {
    if (!replyTo) return undefined;
    const answered = await this.find(authorId, replyTo);
    return answered?.authorId === ownerId ? answered.rootId : undefined;
  }

  private async find(ownerId: string, scrapId: string): Promise<ScrapRow | undefined> {
    const { rows } = await this.cassandra.client.execute(
      'SELECT * FROM by_owner WHERE owner_id = ? AND scrap_id = ?',
      [person(ownerId), scrap(scrapId)],
    );
    return rows[0] && scrapRow(rows[0]);
  }

  private async announce(row: ScrapRow): Promise<void> {
    const event = ScrapsEvent.encode({
      event: {
        $case: 'sent',
        value: {
          scrapId: row.scrapId,
          ownerId: row.ownerId,
          authorId: row.authorId,
          text: row.text,
          rootId: row.rootId,
          sentAt: sentAt(row.scrapId),
          hidden: row.hidden,
          rich: row.rich,
          ...(row.photoId ? { photoId: row.photoId } : {}),
        },
      },
    }).finish();
    try {
      await this.events.send({
        topic: 'scraps',
        key: row.ownerId,
        id: row.scrapId,
        payload: event,
      });
    } catch (error) {
      if (!(error instanceof EventNotSafe)) throw error;
      throw new RpcException({ code: status.UNAVAILABLE, message: 'The scrap is not safe yet' });
    }
  }
}

/** What a key stands for: the page, the scrap answered, the text and the photo. */
function hashOf({ ownerId, replyTo, text, photoId }: Send): Buffer {
  return (
    createHash('sha256')
      // Without a photo, the same as before scraps had photos: keys already kept still match.
      .update(JSON.stringify([ownerId, replyTo ?? '', text, ...(photoId ? [photoId] : [])]))
      .digest()
  );
}

function denied(denial: SendDenial): SendScrapResponse {
  return { outcome: { $case: 'denial', value: denial } };
}
