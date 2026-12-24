import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import {
  type CommunitiesServer,
  CommunitiesService,
  type ListMessageRecipientsResponse,
} from '@orkult/contracts/communities';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;
/** Perfil answers for this many people at a time. */
const CARDS_AT_ONCE = 100;

/** What Mensagens asks Perfil, Amigos and Comunidades before a message goes. */
@Injectable()
export class PeopleClient implements OnApplicationShutdown {
  private readonly logger = new Logger(PeopleClient.name);
  private readonly settings = readSettings({
    FRIENDS_ADDRESS: z.string().min(1),
    PROFILES_ADDRESS: z.string().min(1),
    COMMUNITIES_ADDRESS: z.string().min(1),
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
  private readonly communities = connectTo<CommunitiesServer>(
    CommunitiesService,
    this.settings.COMMUNITIES_ADDRESS,
    DEADLINE_MS,
  );

  /** Those of these people who have a profile: only they have a box of messages. */
  async withProfiles(userIds: string[]): Promise<Set<string>> {
    const found = new Set<string>();
    for (let from = 0; from < userIds.length; from += CARDS_AT_ONCE) {
      const { cards } = await this.ask('Perfil', () =>
        this.profiles.calls.getCards({ userIds: userIds.slice(from, from + CARDS_AT_ONCE) }),
      );
      for (const { userId } of cards) found.add(userId);
    }
    return found;
  }

  /** The friends in one of the sender's groups: a group of someone else's has none. */
  async groupMembers(ownerId: string, groupId: string): Promise<string[]> {
    const { friendIds } = await this.ask('Amigos', () =>
      this.friends.calls.friendsAmong({ ownerId, userIds: [], groupIds: [groupId] }),
    );
    return friendIds;
  }

  /** Who among these people ignores the sender. Never told to the sender. */
  async whoIgnores(senderId: string, among: string[]): Promise<Set<string>> {
    if (among.length === 0) return new Set();
    const { userIds } = await this.ask('Amigos', () =>
      this.friends.calls.whoIgnores({ userId: senderId, among }),
    );
    return new Set(userIds);
  }

  async communityMembers(
    communityId: string,
    senderId: string,
  ): Promise<ListMessageRecipientsResponse['outcome']> {
    const { outcome } = await this.ask('Comunidades', () =>
      this.communities.calls.listMessageRecipients({ communityId, senderId }),
    );
    return outcome;
  }

  /** Without an answer nothing is decided: the site tries again later. */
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
    this.communities.close();
  }
}
