import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { connectTo } from '@orkult/contracts/calls';
import { type MediaServer, MediaService } from '@orkult/contracts/media';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

const DEADLINE_MS = 2_000;

/** Asks Mídia who sees an album. Without an answer, the update waits. */
@Injectable()
export class MediaClient implements OnApplicationShutdown {
  private readonly media = connectTo<MediaServer>(
    MediaService,
    readSettings({ MEDIA_ADDRESS: z.string().min(1) }).MEDIA_ADDRESS,
    DEADLINE_MS,
  );

  albumSeenBy(albumId: string, userIds: string[]): Promise<{ userIds: string[]; title: string }> {
    return this.media.calls.albumSeenBy({ albumId, userIds });
  }

  onApplicationShutdown(): void {
    this.media.close();
  }
}
