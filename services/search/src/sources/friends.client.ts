import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService } from '@orkult/contracts/friends';
import { Closeness } from '@orkult/contracts/search';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/** Asks Amigos who, among the people found, are the viewer's friends and friends of friends. */
@Injectable()
export class FriendsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(FriendsClient.name);
  private readonly friends = connectTo<FriendsServer>(
    FriendsService,
    readSettings({ FRIENDS_ADDRESS: z.string().min(1) }).FRIENDS_ADDRESS,
    DEADLINE_MS,
  );

  /** Without an answer the search still answers, only without friends first. */
  async closeness(viewerId: string, userIds: string[]): Promise<Map<string, Closeness>> {
    const closeness = new Map(userIds.map((id) => [id, Closeness.CLOSENESS_NONE]));
    if (!userIds.length) return closeness;
    try {
      const { friendIds, friendOfFriendIds } = await this.friends.calls.relationsAmong({
        viewerId,
        userIds,
      });
      for (const id of friendOfFriendIds) closeness.set(id, Closeness.CLOSENESS_FRIEND_OF_FRIEND);
      for (const id of friendIds) closeness.set(id, Closeness.CLOSENESS_FRIEND);
    } catch (error) {
      this.logger.warn(`Friends did not answer; the search goes without friends first: ${error}`);
    }
    return closeness;
  }

  onApplicationShutdown(): void {
    this.friends.close();
  }
}
