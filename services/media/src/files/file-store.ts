import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import type { PhotoFiles } from '@orkult/contracts/media';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

/** The private bucket of the albums: no address works without Mídia's signature. */
const BUCKET = 'media';
/** How long an address to send a file works. */
const UPLOAD_SECONDS = 10 * 60;
/** An address to see a photo is signed for the hour it is in and works for two: the same
 * address all hour long, so the browser keeps the photo in its cache. */
const HOUR_MS = 60 * 60 * 1000;
const SEEN_SECONDS = 2 * 60 * 60;

export type Size = 'large' | 'thumb';

/** Where each file of a photo is kept: the original only until the worker has read it. */
export function fileKey(photoId: string, file: Size | 'original'): string {
  return file === 'original' ? `${photoId}/original` : `${photoId}/${file}.jpg`;
}

/** The photos' files in SeaweedFS, through its S3 interface. */
@Injectable()
export class FileStore implements OnApplicationShutdown {
  private readonly inside: S3Client;
  /** The same keys, but the address the browser sees: Envoy keeps that Host as it passes on. */
  private readonly outside: S3Client;

  constructor() {
    const settings = readSettings({
      S3_URL: z.url({ protocol: /^https?$/ }),
      S3_PUBLIC_URL: z.url({ protocol: /^https?$/ }),
      S3_ACCESS_KEY: z.string().min(1),
      S3_SECRET_KEY: z.string().min(1),
    });
    const client = (endpoint: string) =>
      new S3Client({
        endpoint,
        forcePathStyle: true,
        region: 'us-east-1',
        credentials: {
          accessKeyId: settings.S3_ACCESS_KEY,
          secretAccessKey: settings.S3_SECRET_KEY,
        },
        // Otherwise the signed address of an upload carries the checksum of an empty body.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        maxAttempts: 2,
      });
    this.inside = client(settings.S3_URL);
    this.outside = client(settings.S3_PUBLIC_URL);
  }

  /** Where the browser sends the original, once, within ten minutes. */
  uploadAddress(photoId: string): Promise<string> {
    return getSignedUrl(
      this.outside,
      new PutObjectCommand({ Bucket: BUCKET, Key: fileKey(photoId, 'original') }),
      { expiresIn: UPLOAD_SECONDS },
    );
  }

  async files(photoId: string): Promise<PhotoFiles> {
    const [large, thumb] = await Promise.all([
      this.seenAddress(photoId, 'large'),
      this.seenAddress(photoId, 'thumb'),
    ]);
    return { large, thumb };
  }

  /** The size of what arrived, or undefined when nothing did. */
  async originalSize(photoId: string): Promise<number | undefined> {
    try {
      const head = await this.inside.send(
        new HeadObjectCommand({ Bucket: BUCKET, Key: fileKey(photoId, 'original') }),
      );
      return head.ContentLength;
    } catch (error) {
      if ((error as { name?: string }).name === 'NotFound') return undefined;
      throw error;
    }
  }

  async read(photoId: string, file: Size | 'original'): Promise<Buffer> {
    const object = await this.inside.send(
      new GetObjectCommand({ Bucket: BUCKET, Key: fileKey(photoId, file) }),
    );
    if (!object.Body) throw new Error(`photo ${photoId} has no ${file}`);
    return Buffer.from(await object.Body.transformToByteArray());
  }

  async putSizes(photoId: string, sizes: Record<Size, Buffer>): Promise<void> {
    await Promise.all(
      (Object.entries(sizes) as [Size, Buffer][]).map(([size, body]) =>
        this.inside.send(
          new PutObjectCommand({
            Bucket: BUCKET,
            Key: fileKey(photoId, size),
            Body: body,
            ContentType: 'image/jpeg',
            // Only the browser that had the address keeps it, never a cache on the way.
            CacheControl: 'private, max-age=3600',
          }),
        ),
      ),
    );
  }

  /** Every file of these photos. Removing what is already gone is not an error. */
  async remove(photoIds: string[]): Promise<void> {
    if (photoIds.length === 0) return;
    await this.inside.send(
      new DeleteObjectsCommand({
        Bucket: BUCKET,
        Delete: {
          Objects: photoIds.flatMap((photoId) =>
            (['original', 'large', 'thumb'] as const).map((file) => ({
              Key: fileKey(photoId, file),
            })),
          ),
          Quiet: true,
        },
      }),
    );
  }

  async removeOriginals(photoIds: string[]): Promise<void> {
    if (photoIds.length === 0) return;
    await this.inside.send(
      new DeleteObjectsCommand({
        Bucket: BUCKET,
        Delete: {
          Objects: photoIds.map((photoId) => ({ Key: fileKey(photoId, 'original') })),
          Quiet: true,
        },
      }),
    );
  }

  private seenAddress(photoId: string, size: Size): Promise<string> {
    const hour = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
    return getSignedUrl(
      this.outside,
      new GetObjectCommand({ Bucket: BUCKET, Key: fileKey(photoId, size) }),
      { expiresIn: SEEN_SECONDS, signingDate: new Date(hour) },
    );
  }

  onApplicationShutdown(): void {
    this.inside.destroy();
    this.outside.destroy();
  }
}
