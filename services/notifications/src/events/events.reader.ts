import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { languages } from '@orkult/contracts/account-rules';
import { AccountEmailRequested, AccountEvent } from '@orkult/contracts/accounts-events';
import {
  FriendsEvent,
  type InvitationSent,
  type RequestSent,
} from '@orkult/contracts/friends-events';
import { AlbumShared, MediaEvent, type PhotoTagged } from '@orkult/contracts/media-events';
import { CrushEvent, type CrushMatched, type TeaserSent } from '@orkult/contracts/profiles-events';
import { type ScrapSent, ScrapsEvent } from '@orkult/contracts/scraps-events';
import { TestimonialsEvent, type TestimonialWritten } from '@orkult/contracts/testimonials-events';
import { type Repetition, readEvents } from '@orkult/service-kit';
import { EmailsRepository, type NewEmail } from '../emails/emails.repository.js';
import { onceFor } from '../emails/once.js';
import { PeopleClient } from './people.client.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Listens to what Contas, Amigos, Perfil (paqueras and teasers), Recados (scraps and
 * testimonials) and Mídia (tags and shared albums) announce, and turns it into e-mails.
 */
@Injectable()
export class EventsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;

  constructor(
    private readonly emails: EmailsRepository,
    private readonly people: PeopleClient,
  ) {}

  onApplicationBootstrap(): void {
    this.reading = readEvents('notifications', [
      {
        topic: 'accounts.emails',
        decode: readEmail,
        handle: (email: NewEmail, id) => this.emails.add(id, email),
      },
      {
        topic: 'accounts',
        decode: AccountEvent.decode,
        handle: async ({ event }: AccountEvent) => {
          if (event?.$case === 'deleted') await this.emails.eraseOf(event.value.userId);
        },
      },
      {
        topic: 'friends',
        decode: FriendsEvent.decode,
        handle: async ({ event }: FriendsEvent, id) => {
          if (event?.$case === 'requestSent') await this.friendRequest(event.value, id);
          if (event?.$case === 'invited') await this.invitation(event.value, id);
        },
      },
      {
        topic: 'scraps',
        decode: ScrapsEvent.decode,
        handle: async ({ event }: ScrapsEvent, id) => {
          if (event?.$case === 'sent') await this.scrap(event.value, id);
        },
      },
      {
        topic: 'profiles.crushes',
        decode: CrushEvent.decode,
        handle: async ({ event }: CrushEvent, id) => {
          if (event?.$case === 'matched') await this.crushMatch(event.value, id);
          if (event?.$case === 'teaserSent') await this.teaser(event.value, id);
        },
      },
      {
        topic: 'media',
        decode: MediaEvent.decode,
        handle: async ({ event }: MediaEvent) => {
          if (event?.$case === 'tagged') await this.photoTag(event.value);
        },
      },
      {
        topic: 'media.shares',
        decode: AlbumShared.decode,
        handle: (shared: AlbumShared) => this.albumShared(shared),
      },
      {
        topic: 'testimonials',
        decode: TestimonialsEvent.decode,
        handle: async ({ event }: TestimonialsEvent, id) => {
          if (event?.$case === 'written') await this.testimonial(event.value, id);
        },
      },
    ]);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
  }

  /** Whoever left in the meantime, on either side, gets nothing and is named in nothing. */
  private async friendRequest({ fromUserId, toUserId }: RequestSent, id: string): Promise<void> {
    const [mailbox, sender] = await Promise.all([
      this.people.mailbox(toUserId),
      this.people.sender(fromUserId),
    ]);
    if (!mailbox || !sender) return;
    await this.emails.add(id, {
      ...mailbox,
      kind: 'friendRequest',
      token: undefined,
      sender,
      expiresAt: new Date(Date.now() + DAY_MS),
    });
  }

  /** Nobody is told about a scrap from someone they ignore, nor about one on their own page. */
  private async scrap({ ownerId, authorId, hidden }: ScrapSent, id: string): Promise<void> {
    if (hidden || authorId === ownerId) return;
    const [mailbox, sender] = await Promise.all([
      this.people.mailbox(ownerId),
      this.people.sender(authorId),
    ]);
    if (!mailbox || !sender) return;
    await this.emails.add(id, {
      ...mailbox,
      kind: 'scrap',
      token: undefined,
      sender,
      expiresAt: new Date(Date.now() + DAY_MS),
    });
  }

  private async testimonial({ ownerId, authorId }: TestimonialWritten, id: string): Promise<void> {
    const [mailbox, sender] = await Promise.all([
      this.people.mailbox(ownerId),
      this.people.sender(authorId),
    ]);
    if (!mailbox || !sender) return;
    await this.emails.add(id, {
      ...mailbox,
      kind: 'testimonial',
      token: undefined,
      sender,
      expiresAt: new Date(Date.now() + DAY_MS),
    });
  }

  /** Each of the two has an event of their own, so each gets one e-mail. */
  private async crushMatch({ userId, matchId }: CrushMatched, id: string): Promise<void> {
    const [mailbox, sender] = await Promise.all([
      this.people.mailbox(userId),
      this.people.sender(matchId),
    ]);
    if (!mailbox || !sender) return;
    await this.emails.add(id, {
      ...mailbox,
      kind: 'crushMatch',
      token: undefined,
      sender,
      expiresAt: new Date(Date.now() + DAY_MS),
    });
  }

  private async teaser({ fromId, toId, text }: TeaserSent, id: string): Promise<void> {
    const [mailbox, sender] = await Promise.all([
      this.people.mailbox(toId),
      this.people.sender(fromId),
    ]);
    if (!mailbox || !sender) return;
    await this.emails.add(id, {
      ...mailbox,
      kind: 'teaser',
      token: undefined,
      sender,
      message: text,
      expiresAt: new Date(Date.now() + DAY_MS),
    });
  }

  /** Once per photo and person: tagging, untagging and tagging again sends nothing more. */
  private async photoTag({ photoId, personId, taggerId }: PhotoTagged) {
    const [mailbox, sender] = await Promise.all([
      this.people.mailbox(personId),
      this.people.sender(taggerId),
    ]);
    if (!mailbox || !sender) return;
    await this.emails.add(onceFor('photoTag', photoId, personId), {
      ...mailbox,
      kind: 'photoTag',
      token: photoId,
      sender,
      expiresAt: new Date(Date.now() + DAY_MS),
    });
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

  private async invitation({ fromUserId, email, language }: InvitationSent, id: string) {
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
