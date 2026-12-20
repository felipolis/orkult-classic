import { status } from '@grpc/grpc-js';
import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { connectTo } from '@orkult/contracts/calls';
import { type MediaServer, MediaService } from '@orkult/contracts/media';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 1_000;

/** What Recados asks Mídia: the photo a scrap carries is its author's, and from now on shows. */
@Injectable()
export class MediaClient implements OnApplicationShutdown {
  private readonly logger = new Logger(MediaClient.name);
  private readonly media = connectTo<MediaServer>(
    MediaService,
    readSettings({ MEDIA_ADDRESS: z.string().min(1) }).MEDIA_ADDRESS,
    DEADLINE_MS,
  );

  /** Without an answer nothing is decided: the site tries again later. */
  async claimPhoto(authorId: string, photoId: string): Promise<boolean> {
    try {
      return (await this.media.calls.claimScrapPhoto({ authorId, photoId })).claimed;
    } catch (error) {
      this.logger.warn(`Mídia did not answer: ${error}`);
      throw new RpcException({ code: status.UNAVAILABLE, message: 'Mídia did not answer' });
    }
  }

  onApplicationShutdown(): void {
    this.media.close();
  }
}
