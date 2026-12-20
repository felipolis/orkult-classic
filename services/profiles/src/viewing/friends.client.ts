import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { connectTo } from '@orkult/contracts/calls';
import { type FriendsServer, FriendsService, Relation } from '@orkult/contracts/friends';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/** Asks the Friends service what one person is to another. */
@Injectable()
export class FriendsClient implements OnApplicationShutdown {
  private readonly logger = new Logger(FriendsClient.name);
  private readonly friends = connectTo<FriendsServer>(
    FriendsService,
    readSettings({ FRIENDS_ADDRESS: z.string().min(1) }).FRIENDS_ADDRESS,
    DEADLINE_MS,
  );

  /** Without an answer, the viewer is treated as a stranger: they see less, never more. */
  async relation(viewerId: string, ownerId: string): Promise<Relation> {
    try {
      const { relation } = await this.friends.calls.getRelation({ viewerId, ownerId });
      return relation;
    } catch (error) {
      this.logger.warn(
        `Friends did not answer, so ${viewerId} sees ${ownerId} as a stranger: ${error}`,
      );
      return Relation.RELATION_NONE;
    }
  }

  /** For a change only friends may make: without an answer, the change waits for another try. */
  async areFriends(a: string, b: string): Promise<boolean> {
    const { relation } = await this.friends.calls.getRelation({ viewerId: a, ownerId: b });
    return relation === Relation.RELATION_FRIEND;
  }

  /** Whether either of the two ignores the other: without an answer, the change waits. */
  async eitherIgnores(a: string, b: string): Promise<{ aIgnoresB: boolean; bIgnoresA: boolean }> {
    const answer = await this.friends.calls.getRelation({ viewerId: a, ownerId: b });
    return { aIgnoresB: answer.viewerIgnoresOwner, bIgnoresA: answer.ownerIgnoresViewer };
  }

  /** Without an answer, the list waits for the next time the page is opened. */
  async allOf(userId: string): Promise<string[]> {
    const { userIds } = await this.friends.calls.allFriends({ userId });
    return userIds;
  }

  onApplicationShutdown(): void {
    this.friends.close();
  }
}
