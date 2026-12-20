import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type ChatCandidate, type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;
/** Amigos answers about this many people at a time. */
const AT_ONCE = 1_000;

/** What Chat asks Amigos: who may talk, and what ranks a chat list. */
@Injectable()
export class FriendsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(FriendsClient.name);
  private readonly settings = readSettings({ FRIENDS_ADDRESS: z.string().min(1) });
  private readonly friends = connectTo<FriendsServer>(
    FriendsService,
    this.settings.FRIENDS_ADDRESS,
    DEADLINE_MS,
  );

  /** Who among these people is this one's friend, with neither ignoring the other. */
  async partners(userId: string, among: string[]): Promise<Set<string>> {
    const found = new Set<string>();
    for (let from = 0; from < among.length; from += AT_ONCE) {
      const { userIds } = await this.ask(() =>
        this.friends.calls.chatPartners({ userId, among: among.slice(from, from + AT_ONCE) }),
      );
      for (const id of userIds) found.add(id);
    }
    return found;
  }

  async candidates(userId: string): Promise<ChatCandidate[]> {
    const { candidates } = await this.ask(() => this.friends.calls.chatCandidates({ userId }));
    return candidates;
  }

  async allFriends(userId: string): Promise<string[]> {
    const { userIds } = await this.ask(() => this.friends.calls.allFriends({ userId }));
    return userIds;
  }

  /** Without an answer nothing is decided: the page tries again later. */
  private async ask<Answer>(call: () => Promise<Answer>): Promise<Answer> {
    try {
      return await call();
    } catch (error) {
      this.logger.warn(`Amigos did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Amigos did not answer' });
    }
  }

  onApplicationShutdown(): void {
    this.friends.close();
  }
}
