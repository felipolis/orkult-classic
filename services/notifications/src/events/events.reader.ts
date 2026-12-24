import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { languages } from '@orkult/contracts/account-rules';
import { AccountEmailRequested, AccountEvent } from '@orkult/contracts/accounts-events';
import { AppsAnnouncement } from '@orkult/contracts/apps-events';
import { CommunityInvitation, ValidationAsked } from '@orkult/contracts/communities-events';
import { GuestAnswer, Privacy } from '@orkult/contracts/events';
import {
  type EventSummary,
  EventsAnnouncement,
  type GuestAnswered,
} from '@orkult/contracts/events-announcements';
import { FriendsEvent, type InvitationSent } from '@orkult/contracts/friends-events';
import { AlbumShared, MediaEvent } from '@orkult/contracts/media-events';
import { type CaseClosed, ModerationEvent } from '@orkult/contracts/moderation';
import type { ReportableKind } from '@orkult/contracts/moderation-rules';
import type { NoticeKind } from '@orkult/contracts/notice-kinds';
import { CrushEvent, ProfileEvent } from '@orkult/contracts/profiles-events';
import { type ScrapSent, ScrapsEvent } from '@orkult/contracts/scraps-events';
import { StaffEmailRequested } from '@orkult/contracts/staff-events';
import { TestimonialsEvent } from '@orkult/contracts/testimonials-events';
import { erasureReceipts, LiveNotices, type Repetition, readEvents } from '@orkult/service-kit';
import { PeopleClient } from '../clients/people.client.js';
import { EmailsRepository, type NewEmail } from '../emails/emails.repository.js';
import { onceFor } from '../emails/once.js';
import { REPORTED } from '../moderation/reported-kinds.js';
import { type Happened, NoticesService } from '../notices/notices.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { FanOut } from '../updates/fan-out.js';
import { UpdateStore } from '../updates/update-store.js';
import { UpdatesRepository } from '../updates/updates.repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Listens to what Contas, Amigos, Perfil, Recados (scraps and testimonials), Mídia, Comunidades,
 * Eventos, Moderação, Apps and Equipe announce, and turns it into e-mails, the updates of friends and notices to
 * open pages.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private readings: Repetition[] = [];
  private readonly receipts = erasureReceipts('notifications');

  constructor(
    private readonly emails: EmailsRepository,
    private readonly notices: NoticesService,
    private readonly people: PeopleClient,
    private readonly fanOut: FanOut,
    private readonly updates: UpdatesRepository,
    private readonly store: UpdateStore,
    private readonly settings: SettingsService,
    private readonly live: LiveNotices,
  ) {}

  onApplicationBootstrap(): void {
    // Whoever signs up, forgot the password or was invited to the staff is waiting for these: they never wait in line
    // behind the updates of someone with a thousand friends.
    const accountEmails = readEvents('notifications.emails', [
      {
        topic: 'accounts.emails',
        decode: readEmail,
        handle: (email: NewEmail, id) => this.emails.add(id, email),
      },
      {
        topic: 'staff.emails',
        decode: readStaffEmail,
        handle: (email: NewEmail, id) => this.emails.add(id, email),
      },
    ]);
    const everythingElse = readEvents('notifications', [
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case !== 'deleted') return;
          const { userId } = event.value;
          await this.emails.eraseOf(userId);
          await Promise.all([this.store.erase(userId), this.settings.erase(userId)]);
          await this.receipts.confirm(userId);
        },
      },
      {
        topic: 'friends',
        decode: FriendsEvent.decode,
        handle: async ({ event }: FriendsEvent, id, at) => {
          if (event?.$case === 'requestSent') {
            const { fromUserId, toUserId } = event.value;
            await this.tell('friendRequest', { id, at, userId: toUserId, senderId: fromUserId });
          }
          if (event?.$case === 'invited') await this.invitation(event.value, id);
          // "amizade aprovada": the one who asked hears that the other said yes.
          if (event?.$case === 'created') {
            const { requesterId, accepterId } = event.value;
            await this.tell('friendAccepted', {
              id,
              at,
              userId: requesterId,
              senderId: accepterId,
            });
          }
        },
      },
      {
        topic: 'scraps',
        decode: ScrapsEvent.decode,
        handle: async ({ event }: ScrapsEvent, id, at) => {
          if (event?.$case === 'sent') await this.scrap(event.value, id, at);
        },
      },
      {
        topic: 'profiles',
        decode: ProfileEvent.decode,
        handle: async ({ event }: ProfileEvent, id, at) => {
          if (event?.$case === 'fieldsUpdated') await this.fanOut.profile(event.value, id, at);
          if (event?.$case === 'statusSet') await this.fanOut.status(event.value, id, at);
          // Once for each fan: leaving and coming back tells nothing more.
          if (event?.$case === 'fanAdded') {
            const { fanId, idolId } = event.value;
            const once = onceFor('fan', idolId, fanId);
            await this.tell('fan', {
              id: once,
              onceForGood: true,
              at,
              userId: idolId,
              senderId: fanId,
            });
          }
        },
      },
      {
        topic: 'profiles.crushes',
        decode: CrushEvent.decode,
        handle: async ({ event }: CrushEvent, id, at) => {
          // Each of the two has an event of their own, so each is told once.
          if (event?.$case === 'matched') {
            const { userId, matchId } = event.value;
            await this.tell('crushMatch', { id, at, userId, senderId: matchId });
          }
          if (event?.$case === 'teaserSent') {
            const { fromId, toId, text } = event.value;
            await this.tell('teaser', { id, at, userId: toId, senderId: fromId, detail: text });
          }
        },
      },
      {
        topic: 'media',
        decode: MediaEvent.decode,
        handle: async ({ event }: MediaEvent, id, at) => {
          switch (event?.$case) {
            // Once per photo and person: tagging, untagging and tagging again sends nothing more.
            case 'tagged': {
              const { photoId, personId, taggerId } = event.value;
              const once = onceFor('photoTag', photoId, personId);
              return this.tell('photoTag', {
                id: once,
                onceForGood: true,
                at,
                userId: personId,
                senderId: taggerId,
                target: photoId,
              });
            }
            case 'photosAdded':
              return this.fanOut.photos(event.value, id, at);
            case 'videoAdded':
              return this.fanOut.video(event.value, id, at);
            case 'albumDeleted':
              return this.updates.withdraw(`album:${event.value.albumId}`);
            case 'videoRemoved':
              return this.updates.withdraw(`video:${event.value.videoId}`);
          }
        },
      },
      {
        topic: 'media.shares',
        decode: AlbumShared.decode,
        handle: (shared: AlbumShared) => this.albumShared(shared),
      },
      {
        topic: 'communities.validations',
        decode: ValidationAsked.decode,
        handle: (asked: ValidationAsked, id) => this.validationAsked(asked, id),
      },
      {
        topic: 'communities.invitations',
        decode: CommunityInvitation.decode,
        handle: async (invitation: CommunityInvitation, _, at) => {
          const { communityId, communityName, inviterId, userIds } = invitation;
          const inviter = await this.people.sender(inviterId);
          // Once from each friend: inviting again tells nothing more.
          for (const userId of userIds) {
            const invited = {
              id: onceFor('communityInvite', communityId, inviterId, userId),
              onceForGood: true,
              at,
              userId,
              senderId: inviterId,
              target: communityId,
              detail: communityName,
            };
            await this.tellFrom(inviter, 'communityInvite', invited);
          }
        },
      },
      {
        topic: 'events',
        decode: EventsAnnouncement.decode,
        handle: ({ announcement }: EventsAnnouncement, id, at) => this.event(announcement, id, at),
      },
      {
        topic: 'moderation',
        decode: ModerationEvent.decode,
        handle: async ({ event }: ModerationEvent, id) => {
          if (event?.$case === 'closed') await this.caseClosed(event.value, id);
        },
      },
      {
        topic: 'apps',
        decode: AppsAnnouncement.decode,
        handle: async ({ announcement }: AppsAnnouncement, id, at) => {
          switch (announcement?.$case) {
            case 'activity':
              return this.fanOut.app(announcement.value, id, at);
            case 'removed':
              return this.fanOut.appRemoved(announcement.value);
            // Taken down by the staff, or its developer left: gone from everyone's updates.
            case 'unlisted':
              return this.updates.withdraw(`app:${announcement.value.appId}`);
          }
        },
      },
      {
        topic: 'testimonials',
        decode: TestimonialsEvent.decode,
        handle: async ({ event }: TestimonialsEvent, id, at) => {
          if (event?.$case === 'written') {
            const { ownerId, authorId } = event.value;
            await this.tell('testimonial', { id, at, userId: ownerId, senderId: authorId });
          }
          if (event?.$case === 'accepted') await this.fanOut.testimonial(event.value, id, at);
          if (event?.$case === 'removed') {
            await this.updates.withdraw(`testimonial:${event.value.testimonialId}`);
          }
        },
      },
    ]);
    this.readings = [accountEmails, everythingElse];
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(this.readings.map((reading) => reading.stop()));
    await this.receipts.close();
  }

  /**
   * Invitations, changes and cancellations go by e-mail; an answer only to the owner's box, which
   * Eventos keeps. Whoever says yes to an event everyone may see is news to their friends, until
   * they say otherwise, or the event goes private or is cancelled.
   */
  private async event(
    announcement: EventsAnnouncement['announcement'],
    id: string,
    at: Date,
  ): Promise<void> {
    switch (announcement?.$case) {
      case 'invited': {
        const { event, guestIds } = announcement.value;
        if (!event) return;
        await this.eventNotices('eventInvite', event, guestIds, at, (userId) =>
          onceFor('eventInvite', event.eventId, userId),
        );
        return this.live.tellAll(guestIds, { changed: 'events' });
      }
      case 'answered':
        return this.answered(announcement.value, id, at);
      case 'changed': {
        const { event, guestIds, goingIds, told } = announcement.value;
        if (!event) return;
        if (event.privacy === Privacy.PRIVACY_PRIVATE) await this.notGoing(event, goingIds);
        else await this.stillGoing(event, goingIds, id, at);
        if (!told) return;
        await this.eventNotices('eventChanged', event, guestIds, at, (userId) =>
          onceFor('eventChanged', id, userId),
        );
        return this.live.tellAll(guestIds, { changed: 'events' });
      }
      case 'cancelled': {
        const { event, guestIds, goingIds } = announcement.value;
        if (!event) return;
        await this.notGoing(event, goingIds);
        await this.eventNotices('eventCancelled', event, guestIds, at, (userId) =>
          onceFor('eventCancelled', event.eventId, userId),
        );
        return this.live.tellAll(guestIds, { changed: 'events' });
      }
    }
  }

  private async answered({ event, userId, answer }: GuestAnswered, id: string, at: Date) {
    if (!event) return;
    if (answer === GuestAnswer.GUEST_ANSWER_YES && event.privacy !== Privacy.PRIVACY_PRIVATE) {
      await this.fanOut.going(userId, event.eventId, event.title, id, at);
    } else {
      await this.notGoing(event, [userId]);
    }
    await this.live.tellAll([event.ownerId], { changed: 'events' });
  }

  /** An event no longer private: who was already going shows as going, once. */
  private async stillGoing(event: EventSummary, userIds: string[], id: string, at: Date) {
    for (const userId of userIds) {
      await this.fanOut.stillGoing(userId, event.eventId, event.title, `${id}:${userId}`, at);
    }
  }

  private async notGoing(event: EventSummary, userIds: string[]) {
    for (const userId of userIds) await this.fanOut.notGoing(userId, event.eventId);
  }

  /** In each guest's language, from the owner; nothing if the owner left. */
  private async eventNotices(
    kind: 'eventInvite' | 'eventChanged' | 'eventCancelled',
    { eventId, ownerId, title }: EventSummary,
    guestIds: string[],
    at: Date,
    idOf: (userId: string) => string,
  ) {
    const owner = await this.people.sender(ownerId);
    for (const userId of guestIds) {
      const told = {
        id: idOf(userId),
        at,
        userId,
        senderId: ownerId,
        target: eventId,
        detail: title,
      };
      await this.tellFrom(owner, kind, told);
    }
  }

  /** Nobody is told about a scrap from someone they ignore, nor about one on their own page. */
  private async scrap({ ownerId, authorId, hidden }: ScrapSent, id: string, at: Date) {
    if (hidden || authorId === ownerId) return;
    await this.tell('scrap', { id, at, userId: ownerId, senderId: authorId });
  }

  /**
   * One thing that happened, told as the person chose: by e-mail, as a message on Orkult, both or
   * neither. Whoever left in the meantime, on either side, gets nothing and is named in nothing.
   */
  private async tell(kind: NoticeKind, happened: Happened): Promise<void> {
    await this.tellFrom(await this.people.sender(happened.senderId), kind, happened);
  }

  /** The same, when its sender was asked for already: one of an event tells all its guests. */
  private async tellFrom(
    sender: Awaited<ReturnType<PeopleClient['sender']>>,
    kind: NoticeKind,
    happened: Happened,
  ): Promise<void> {
    const { id, userId, detail, target, onceForGood } = happened;
    if (!sender || (onceForGood && (await this.notices.toldForGood(id)))) return;
    const mailbox = await this.people.mailbox(userId);
    if (!mailbox) return;
    await this.emails.add(id, {
      ...mailbox,
      kind,
      token: target,
      sender,
      ...(detail === undefined ? {} : { message: detail }),
      expiresAt: new Date(Date.now() + DAY_MS),
    });
    await this.notices.add(kind, happened);
    if (onceForGood) await this.notices.tellNoMore(happened);
  }

  /**
   * Each reporter hears that the staff decided, in their language: whether something was done,
   * never what nor against whom. Whoever left meanwhile gets nothing.
   */
  private async caseClosed({ kind, reporterIds, acted }: CaseClosed, id: string) {
    const emailKind = acted ? 'reportActed' : 'reportDismissed';
    for (const userId of new Set(reporterIds)) {
      const mailbox = await this.people.mailbox(userId);
      const reported = mailbox && REPORTED[mailbox.language][kind as ReportableKind];
      if (!mailbox || !reported) continue;
      await this.emails.add(onceFor(emailKind, id, userId), {
        ...mailbox,
        kind: emailKind,
        token: undefined,
        sender: undefined,
        message: reported,
        expiresAt: new Date(Date.now() + DAY_MS),
      });
    }
  }

  /**
   * One e-mail per address, each with its own link, in the owner's language. Each share's id
   * stands for the event's: the same event twice still makes one e-mail per address.
   */
  private async albumShared({ ownerId, message, sharedWith }: AlbumShared) {
    const [owner, sender] = await Promise.all([
      this.people.mailbox(ownerId),
      this.people.sender(ownerId),
    ]);
    if (!owner || !sender) return;
    for (const { address, linkKey, shareId } of sharedWith) {
      await this.emails.add(shareId, {
        kind: 'albumShared',
        language: owner.language,
        recipient: address,
        userId: undefined,
        token: linkKey,
        sender,
        message,
        expiresAt: new Date(Date.now() + DAY_MS),
      });
    }
  }

  /**
   * The link into a validated community, to the address the person typed, in their language. The
   * person is named in nothing: whoever reads it may not know them.
   */
  private async validationAsked(
    { userId, communityName, address, token }: ValidationAsked,
    id: string,
  ) {
    const mailbox = await this.people.mailbox(userId);
    if (!mailbox) return;
    await this.emails.add(id, {
      kind: 'communityValidation',
      language: mailbox.language,
      recipient: address,
      userId,
      token,
      sender: undefined,
      message: communityName,
      expiresAt: new Date(Date.now() + DAY_MS),
    });
  }

  private async invitation({ fromUserId, email, language, message }: InvitationSent, id: string) {
    const known = languages.find((each) => each === language);
    const sender = await this.people.sender(fromUserId);
    if (!known || !sender) return;
    await this.emails.add(id, {
      kind: 'invitation',
      language: known,
      recipient: email,
      userId: undefined,
      token: undefined,
      sender,
      message,
      expiresAt: new Date(Date.now() + DAY_MS),
    });
  }
}

function readEmail(payload: Uint8Array): NewEmail {
  const { to, language, userId, expiresAt, email } = AccountEmailRequested.decode(payload);
  const known = languages.find((each) => each === language);
  if (!email || !known || !expiresAt) throw new Error('not an e-mail we know how to write');
  return {
    kind: email.$case,
    language: known,
    recipient: to,
    userId,
    token: 'token' in email.value ? email.value.token : undefined,
    sender: undefined,
    expiresAt,
  };
}

function readStaffEmail(payload: Uint8Array): NewEmail {
  const { to, expiresAt, email } = StaffEmailRequested.decode(payload);
  if (!email || !expiresAt) throw new Error('not an e-mail we know how to write');
  return {
    kind: email.$case,
    language: 'pt-BR',
    recipient: to,
    userId: undefined,
    token: 'token' in email.value ? email.value.token : undefined,
    sender: 'inviterName' in email.value ? { name: email.value.inviterName } : undefined,
    message: 'clientAddress' in email.value ? email.value.clientAddress : undefined,
    expiresAt,
  };
}
