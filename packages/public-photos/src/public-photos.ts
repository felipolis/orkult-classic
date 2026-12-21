import {
  DeleteObjectsCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import type { PhotoSizes } from './resize.js';

/** A photo never changes under the same name: a new one gets a new name. */
const FOREVER = 'public, max-age=31536000, immutable';

/** Where a photo of this bucket is seen: the site shows each public bucket at its own name. */
export function photoPaths(bucket: string, photo: string): { photo: string; smallPhoto: string } {
  return { photo: `/${bucket}/${photo}.jpg`, smallPhoto: `/${bucket}/${photo}-small.jpg` };
}

/**
 * A bucket anyone may read, in SeaweedFS through its S3 interface. Each service writes its own;
 * the service names it, and reads its keys from its settings.
 */
export class PublicPhotos {
  private readonly s3: S3Client;

  constructor(private readonly bucket: string) {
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

  pathsOf(photo: string): { photo: string; smallPhoto: string } {
    return photoPaths(this.bucket, photo);
  }

  async put(photo: string, { large, small }: PhotoSizes): Promise<void> {
    await Promise.all([
      this.putOne(`${photo}.jpg`, large),
      this.putOne(`${photo}-small.jpg`, small),
    ]);
  }

  /** The larger size, as kept: for the copy a report takes to the staff. */
  async read(photo: string): Promise<Buffer | undefined> {
    try {
      const { Body } = await this.s3.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: `${photo}.jpg` }),
      );
      return Body ? Buffer.from(await Body.transformToByteArray()) : undefined;
    } catch (error) {
      if (error instanceof NoSuchKey) return undefined;
      throw error;
    }
  }

  /** Erasing what is already gone is not an error. */
  async erase(photo: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: { Objects: [{ Key: `${photo}.jpg` }, { Key: `${photo}-small.jpg` }], Quiet: true },
      }),
    );
  }

  private async putOne(key: string, body: Buffer): Promise<void> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: 'image/jpeg',
        CacheControl: FOREVER,
      }),
    );
  }

  /** For the service's shutdown. */
  close(): void {
    this.s3.destroy();
  }
}
