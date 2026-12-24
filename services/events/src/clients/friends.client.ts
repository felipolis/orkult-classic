import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/** What Eventos asks Amigos: whom one may invite, and whom an owner ignores. */
@Injectable()
export class FriendsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(FriendsClient.name);
  private readonly settings = readSettings({ FRIENDS_ADDRESS: z.string().min(1) });
  private readonly friends = connectTo<FriendsServer>(
    FriendsService,
    this.settings.FRIENDS_ADDRESS,
    DEADLINE_MS,
  );

  /** Who among these people is the owner's friend, with neither ignoring the other. */
  async closeFriends(ownerId: string, among: string[]): Promise<string[]> {
    if (among.length === 0) return [];
    const { userIds } = await this.ask(() =>
      this.friends.calls.closeFriends({ userId: ownerId, among }),
    );
    return userIds;
  }

  async ownerIgnores(ownerId: string, viewerId: string): Promise<boolean> {
    const answer = await this.ask(() => this.friends.calls.getRelation({ viewerId, ownerId }));
    return answer.ownerIgnoresViewer;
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
