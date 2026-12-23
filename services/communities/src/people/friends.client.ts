import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/** What Comunidades asks Amigos: whom someone may invite. */
@Injectable()
export class FriendsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(FriendsClient.name);
  private readonly friends = connectTo<FriendsServer>(
    FriendsService,
    readSettings({ FRIENDS_ADDRESS: z.string().min(1) }).FRIENDS_ADDRESS,
    DEADLINE_MS,
  );

  /** Who among these is the person's friend, with neither ignoring the other. */
  async closeFriends(userId: string, among: string[]): Promise<string[]> {
    if (!among.length) return [];
    try {
      return (await this.friends.calls.closeFriends({ userId, among })).userIds;
    } catch (error) {
      this.logger.warn(`Amigos did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Amigos did not answer' });
    }
  }

  onApplicationShutdown(): void {
    this.friends.close();
  }
}
