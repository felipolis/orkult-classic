import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService, Relation } from '@orkult/contracts/friends';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

export { Relation };

/** What Mídia asks Amigos and Perfil: who is whose friend, and who has a profile. */
@Injectable()
export class PeopleClient implements OnApplicationShutdown {
  private readonly logger = new Logger(PeopleClient.name);
  private readonly settings = readSettings({
    FRIENDS_ADDRESS: z.string().min(1),
    PROFILES_ADDRESS: z.string().min(1),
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

  /** How the viewer stands to the owner; someone not signed in is nobody's friend. */
  async relation(ownerId: string, viewerId: string | undefined): Promise<Relation> {
    if (!viewerId) return Relation.RELATION_NONE;
    if (viewerId === ownerId) return Relation.RELATION_SELF;
    const answer = await this.ask('Amigos', () =>
      this.friends.calls.getRelation({ viewerId, ownerId }),
    );
    return answer.relation;
  }

  /** Friends, or the same person. */
  async areClose(a: string, b: string): Promise<boolean> {
    const relation = await this.relation(a, b);
    return relation === Relation.RELATION_FRIEND || relation === Relation.RELATION_SELF;
  }

  /** The owner's friends among these people and in these groups: whom an album may be shown to. */
  async friendsAmong(ownerId: string, userIds: string[], groupIds: string[]): Promise<string[]> {
    const { friendIds } = await this.ask('Amigos', () =>
      this.friends.calls.friendsAmong({ ownerId, userIds, groupIds }),
    );
    return friendIds;
  }

  async hasProfile(userId: string): Promise<boolean> {
    const { cards } = await this.ask('Perfil', () =>
      this.profiles.calls.getCards({ userIds: [userId] }),
    );
    return cards.length === 1;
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
  }
}
