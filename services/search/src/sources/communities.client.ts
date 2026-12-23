import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import {
  type CommunitiesServer,
  CommunitiesService,
  SectionMode,
} from '@orkult/contracts/communities';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/** Asks Comunidades whether the viewer may read the forum they search in. */
@Injectable()
export class CommunitiesClient implements OnApplicationShutdown {
  private readonly logger = new Logger(CommunitiesClient.name);
  private readonly communities = connectTo<CommunitiesServer>(
    CommunitiesService,
    readSettings({ COMMUNITIES_ADDRESS: z.string().min(1) }).COMMUNITIES_ADDRESS,
    DEADLINE_MS,
  );

  /** Without an answer nothing is searched: its topics may be for members only. */
  async seesForum(viewerId: string, communityId: string): Promise<boolean> {
    try {
      const { community, seesContent } = await this.communities.calls.getCommunity({
        communityId,
        viewerId,
      });
      return seesContent && community?.sections?.forum !== SectionMode.SECTION_MODE_OFF;
    } catch (error) {
      this.logger.warn(`Comunidades did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Comunidades did not answer' });
    }
  }

  onApplicationShutdown(): void {
    this.communities.close();
  }
}
