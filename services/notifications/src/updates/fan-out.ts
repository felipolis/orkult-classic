import { Injectable } from '@nestjs/common';
import type { AppActivity, AppRemoved } from '@orkult/contracts/apps-events';
import type { PhotosAdded, VideoAdded } from '@orkult/contracts/media-events';
import type { FieldsUpdated, StatusSet } from '@orkult/contracts/profiles-events';
import type { TestimonialAccepted } from '@orkult/contracts/testimonials-events';
import { render } from '@orkult/formatting';
import { LiveNotices } from '@orkult/service-kit';
import { FriendsClient } from '../clients/friends.client.js';
import { MediaClient } from '../clients/media.client.js';
import { SettingsService } from '../settings/settings.service.js';
import { updateIdOf, type What } from './update.js';
import { type NewUpdate, UpdateStore } from './update-store.js';
import { UpdatesRepository } from './updates.repository.js';

/**
 * Turns what friends did into updates: a copy in the box of each friend who may see it, at
 * most 1.000, and a notice to the pages they have open. Each method may run twice for the same
 * event and writes the same rows again.
 */
@Injectable()
export class FanOut {
  constructor(
    private readonly store: UpdateStore,
    private readonly repository: UpdatesRepository,
    private readonly settings: SettingsService,
    private readonly friends: FriendsClient,
    private readonly media: MediaClient,
    private readonly live: LiveNotices,
  ) {}

  /** Photos of one album within an hour are one update, and its count grows. */
  async photos({ ownerId, albumId, photoIds }: PhotosAdded, eventId: string, at: Date) {
    const sender = await this.senderOf(ownerId);
    if (!sender) return;
    const [{ updateId, count, startedAt }, friendIds] = await Promise.all([
      this.repository.batchPhotos(albumId, photoIds, at, eventId),
      this.friends.allOf(ownerId),
    ]);
    const { userIds, title } = await this.media.albumSeenBy(albumId, friendIds);
    // The album is gone, or it is the album of scraps: no news.
    if (!title) return;
    await this.deliver(
      {
        updateId,
        actorId: ownerId,
        content: `album:${albumId}`,
        what: { $case: 'photos', value: { albumId, albumTitle: title, count } },
        // The copies of the bigger count stay, even when two handlings of the batch cross.
        version: startedAt.getTime() * 1000 + count,
      },
      userIds,
    );
  }

  async video({ videoId, ownerId, title }: VideoAdded, eventId: string, at: Date) {
    await this.toFriends(ownerId, `video:${videoId}`, eventId, at, {
      $case: 'video',
      value: { videoId, title },
    });
  }

  /**
   * Only the fields this save filled or changed; a save that changed nothing is no news. Older
   * updates of the tab that show a value no longer there, or no longer shared, are taken back.
   */
  async profile({ userId, tab, fields, changed }: FieldsUpdated, eventId: string, at: Date) {
    await this.takeBackStale(userId, tab, fields);
    const news = fields.filter(({ name }) => changed.includes(name));
    if (news.length === 0) return;
    await this.toFriends(userId, `profile:${userId}`, eventId, at, {
      $case: 'profile',
      value: { tab, fields: news.map(({ name, values }) => ({ name, values })) },
    });
  }

  /** Taking the status away is no news. */
  async status({ userId, text }: StatusSet, eventId: string, at: Date) {
    if (!text) return;
    await this.toFriends(userId, `status:${userId}`, eventId, at, {
      $case: 'status',
      value: { html: render(text, false) },
    });
  }

  /** "recebeu um depoimento": the owner's friends hear of it once it is accepted. */
  async testimonial(
    { testimonialId, authorId, ownerId }: TestimonialAccepted,
    eventId: string,
    at: Date,
  ) {
    await this.toFriends(ownerId, `testimonial:${testimonialId}`, eventId, at, {
      $case: 'testimonial',
      value: { authorId },
    });
  }

  /** "vai a": friends hear that someone is going to an event they may all see. */
  async going(userId: string, eventId: string, title: string, id: string, at: Date) {
    await this.toFriends(userId, `event:${eventId}:${userId}`, id, at, {
      $case: 'going',
      value: { eventId, title },
    });
  }

  /** Going already, as an update of its own; told only if no update says so yet. */
  async stillGoing(userId: string, eventId: string, title: string, id: string, at: Date) {
    const told = (await this.store.allOwnOf(userId, 'going')).some(
      ({ what }) => what.value.eventId === eventId,
    );
    if (!told) await this.going(userId, eventId, title, id, at);
  }

  /**
   * Taken back once the person is not going, or the event is private or cancelled. Each "yes"
   * is an update of its own, so saying yes again later is news again.
   */
  async notGoing(userId: string, eventId: string) {
    const stale = (await this.store.allOwnOf(userId, 'going')).filter(
      ({ what }) => what.value.eventId === eventId,
    );
    for (const { updateId } of stale) {
      await this.repository.withdraw(`update:${updateId}`);
      await this.store.forgetOwn(userId, updateId);
    }
  }

  /**
   * What an app says its owner did, in the app's words. Apps lets it through only from the owner's
   * own use, three an app a day, and only while they let the app post updates.
   */
  async app({ userId, appId, appTitle, title }: AppActivity, eventId: string, at: Date) {
    await this.toFriends(userId, `app:${appId}`, eventId, at, {
      $case: 'app',
      value: { appId, appTitle, title },
    });
  }

  /** Inferred: an app removed takes back what it posted for that person, as its data goes. */
  async appRemoved({ userId, appId }: AppRemoved) {
    const posted = (await this.store.allOwnOf(userId, 'app')).filter(
      ({ what }) => what.value.appId === appId,
    );
    for (const { updateId } of posted) {
      await this.repository.withdraw(`update:${updateId}`);
      await this.store.forgetOwn(userId, updateId);
    }
  }

  private async takeBackStale(userId: string, tab: string, shared: FieldsUpdated['fields']) {
    const now = new Map(shared.map(({ name, values }) => [name, values.join('\n')]));
    const stale = (await this.store.allOwnOf(userId, 'profile')).filter(
      ({ what }) =>
        what.value.tab === tab &&
        what.value.fields.some(({ name, values }) => now.get(name) !== values.join('\n')),
    );
    for (const { updateId } of stale) {
      await this.repository.withdraw(`update:${updateId}`);
      await this.store.forgetOwn(userId, updateId);
    }
  }

  private async toFriends(actorId: string, content: string, eventId: string, at: Date, what: What) {
    if (!(await this.senderOf(actorId))) return;
    await this.deliver(
      { updateId: updateIdOf(at, eventId), actorId, content, what },
      await this.friends.allOf(actorId),
    );
  }

  /** Nobody hears of someone who left, nor of someone who hides their updates. */
  private async senderOf(actorId: string): Promise<boolean> {
    const [erased, hiding] = await Promise.all([
      this.repository.isErased(actorId),
      this.settings.hidingOf([actorId]),
    ]);
    return !erased && !hiding.has(actorId);
  }

  /**
   * Someone who left while the copies were written keeps none: leaving marks the person before it
   * clears their boxes, so a copy written after the clearing finds the mark here.
   */
  private async deliver(update: NewUpdate, recipientIds: string[]): Promise<void> {
    await this.store.deliver(update, recipientIds);
    const erased = await this.repository.erasedAmong([update.actorId, ...recipientIds]);
    if (erased.has(update.actorId)) await this.store.forgetOwn(update.actorId, update.updateId);
    await this.store.takeBack(update.updateId, [...erased]);
    await this.live.tellAll(
      recipientIds.filter((id) => !erased.has(id)),
      { changed: 'updates' },
    );
  }
}
