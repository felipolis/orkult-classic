import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type ProfilesServer, ProfilesService } from '@orkult/contracts/profiles';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/** What Comunidades asks Perfil: whether someone has a profile, as one needs to take part. */
@Injectable()
export class ProfilesClient implements OnApplicationShutdown {
  private readonly logger = new Logger(ProfilesClient.name);
  private readonly profiles = connectTo<ProfilesServer>(
    ProfilesService,
    readSettings({ PROFILES_ADDRESS: z.string().min(1) }).PROFILES_ADDRESS,
    DEADLINE_MS,
  );

  /** Without an answer nothing is decided: the site tries again later. */
  async hasProfile(userId: string): Promise<boolean> {
    try {
      const { cards } = await this.profiles.calls.getCards({ userIds: [userId] });
      return cards.length === 1;
    } catch (error) {
      this.logger.warn(`Perfil did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Perfil did not answer' });
    }
  }

  onApplicationShutdown(): void {
    this.profiles.close();
  }
}
