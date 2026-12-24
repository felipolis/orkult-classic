import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService, Relation } from '@orkult/contracts/friends';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

export type Between = {
  relation: Relation;
  /** Friends, or the author's own page: HTML is allowed. */
  close: boolean;
  /** Told to nobody: the author must not find out. */
  ownerIgnoresAuthor: boolean;
};

/** What Recados asks Perfil and Amigos before a scrap is written. */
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

  /** Both have a profile: a scrapbook only exists with one. */
  async bothHaveProfiles(authorId: string, ownerId: string): Promise<boolean> {
    const ids = [...new Set([authorId, ownerId])];
    const { cards } = await this.ask('Perfil', () =>
      this.profiles.calls.getCards({ userIds: ids }),
    );
    return cards.length === ids.length;
  }

  async between(authorId: string, ownerId: string): Promise<Between> {
    const answer = await this.ask('Amigos', () =>
      this.friends.calls.getRelation({ viewerId: authorId, ownerId }),
    );
    return {
      relation: answer.relation,
      close:
        answer.relation === Relation.RELATION_FRIEND || answer.relation === Relation.RELATION_SELF,
      ownerIgnoresAuthor: answer.ownerIgnoresViewer,
    };
  }

  /** How far the viewer stands from the owner: only asked when the owner chose a circle. */
  async relation(viewerId: string, ownerId: string): Promise<Relation> {
    if (viewerId === ownerId) return Relation.RELATION_SELF;
    const answer = await this.ask('Amigos', () =>
      this.friends.calls.getRelation({ viewerId, ownerId }),
    );
    return answer.relation;
  }

  /** Every friend, with neither ignoring the other. */
  async closeFriends(userId: string): Promise<string[]> {
    const { userIds } = await this.ask('Amigos', () => this.friends.calls.allFriends({ userId }));
    return this.closeAmong(userId, userIds);
  }

  /** Who of these is a friend, with neither ignoring the other. */
  async closeAmong(userId: string, among: string[]): Promise<string[]> {
    if (among.length === 0) return [];
    const answer = await this.ask('Amigos', () =>
      this.friends.calls.closeFriends({ userId, among }),
    );
    return answer.userIds;
  }

  /** Who of these writes about any of the words in what they like; nobody while Perfil is away. */
  async interestedIn(userIds: string[], words: string[]): Promise<string[]> {
    if (userIds.length === 0 || words.length === 0) return [];
    try {
      return (await this.profiles.calls.interestedIn({ userIds, words })).userIds;
    } catch (error) {
      this.logger.warn(`Perfil did not say who is interested: ${error}`);
      return [];
    }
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
