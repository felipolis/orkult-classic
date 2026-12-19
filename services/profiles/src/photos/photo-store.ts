import { DeleteObjectsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

/** The bucket anyone may read, through the address /photos of the site. */
const BUCKET = 'photos';
/** A photo never changes under the same name: a new one gets a new name. */
const FOREVER = 'public, max-age=31536000, immutable';

export type PhotoSizes = { large: Buffer; small: Buffer };

export function photoPaths(photo: string): { photo: string; smallPhoto: string } {
  return { photo: `/${BUCKET}/${photo}.jpg`, smallPhoto: `/${BUCKET}/${photo}-small.jpg` };
}

/** Where the photos live: SeaweedFS, through its S3 interface. */
@Injectable()
export class PhotoStore implements OnApplicationShutdown {
  private readonly s3: S3Client;

  constructor() {
    const settings = readSettings({
      S3_URL: z.url({ protocol: /^https?$/ }),
      S3_ACCESS_KEY: z.string().min(1),
      S3_SECRET_KEY: z.string().min(1),
    });
    this.s3 = new S3Client({
      endpoint: settings.S3_URL,
      forcePathStyle: true,
      region: 'us-east-1',
      credentials: { accessKeyId: settings.S3_ACCESS_KEY, secretAccessKey: settings.S3_SECRET_KEY },
      maxAttempts: 2,
    });
  }

  async put(photo: string, { large, small }: PhotoSizes): Promise<void> {
    await Promise.all([
      this.putOne(`${photo}.jpg`, large),
      this.putOne(`${photo}-small.jpg`, small),
    ]);
  }

  /** Erasing what is already gone is not an error. */
  async erase(photo: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectsCommand({
        Bucket: BUCKET,
        Delete: { Objects: [{ Key: `${photo}.jpg` }, { Key: `${photo}-small.jpg` }], Quiet: true },
      }),
    );
  }

  private async putOne(key: string, body: Buffer): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: body,
        ContentType: 'image/jpeg',
        CacheControl: FOREVER,
      }),
    );
  }

  onApplicationShutdown(): void {
    this.s3.destroy();
  }
}
