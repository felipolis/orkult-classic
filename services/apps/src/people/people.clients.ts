import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import {
  type MessagesServer,
  MessagesService,
  type SendMessageResponse,
} from '@orkult/contracts/messages';
import { type Card, type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;
/** Perfil gives at most this many cards a call. */
const CARDS_PER_CALL = 100;

/** What Apps asks the services of people: friends, names and photos, and the inbox. */
@Injectable()
export class People implements OnApplicationShutdown {
  private readonly logger = new Logger(People.name);
  private readonly settings = readSettings({
    FRIENDS_ADDRESS: z.string().min(1),
    PROFILES_ADDRESS: z.string().min(1),
    MESSAGES_ADDRESS: z.string().min(1),
  });
  private readonly friends = connectTo<FriendsServer>(
    FriendsService,
    this.settings.FRIENDS_ADDRESS,
    DEADLINE_MS,
  );
  private readonly profiles = connectTo<ProfilesServer>(
    ProfilesService,
    this.settings.PROFILES_ADDRESS,
    DEADLINE_MS,
  );
  private readonly messages = connectTo<MessagesServer>(
    MessagesService,
    this.settings.MESSAGES_ADDRESS,
    DEADLINE_MS,
  );

  async friendsOf(userId: string): Promise<string[]> {
    const { userIds } = await this.ask('Amigos', () => this.friends.calls.allFriends({ userId }));
    return userIds;
  }

  /** Who among these people is the person's friend, with neither ignoring the other. */
  async closeFriends(userId: string, among: string[]): Promise<string[]> {
    if (among.length === 0) return [];
    const { userIds } = await this.ask('Amigos', () =>
      this.friends.calls.closeFriends({ userId, among }),
    );
    return userIds;
  }

  /** Whether what someone put on their profile is there for another: not ignored, and let in. */
  async showsProfile(ownerId: string, viewerId: string): Promise<boolean> {
    const [{ ownerIgnoresViewer }, { sees }] = await Promise.all([
      this.ask('Amigos', () => this.friends.calls.getRelation({ viewerId, ownerId })),
      this.ask('Perfil', () => this.profiles.calls.seesPage({ ownerId, viewerId })),
    ]);
    return sees && !ownerIgnoresViewer;
  }

  /** In the order asked; someone who left is not among them. */
  async cards(userIds: string[]): Promise<Card[]> {
    const slices = [];
    for (let start = 0; start < userIds.length; start += CARDS_PER_CALL) {
      const slice = userIds.slice(start, start + CARDS_PER_CALL);
      slices.push(this.ask('Perfil', () => this.profiles.calls.getCards({ userIds: slice })));
    }
    return (await Promise.all(slices)).flatMap(({ cards }) => cards);
  }

  async send(
    senderId: string,
    sendKey: string,
    personId: string,
    subject: string,
    body: string,
  ): Promise<SendMessageResponse> {
    return this.ask('Mensagens', () =>
      this.messages.calls.sendMessage({
        senderId,
        sendKey,
        to: { $case: 'personId', value: personId },
        subject,
        body,
      }),
    );
  }

  /** Without an answer nothing is decided: the page tries again later. */
  private async ask<Answer>(service: string, call: () => Promise<Answer>): Promise<Answer> {
    try {
      return await call();
    } catch (error) {
      this.logger.warn(`${service} did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: `${service} did not answer` });
    }
  }

  onApplicationShutdown(): void {
    this.friends.close();
    this.profiles.close();
    this.messages.close();
  }
}
