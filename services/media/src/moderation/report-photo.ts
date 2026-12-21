import { Injectable } from '@nestjs/common';
import { contentKey, EVIDENCE_IMAGE_SIDE, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { type Content, ContentKind, type Reason, Report } from '@orkult/contracts/reports';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool, type PoolClient } from 'pg';
import sharp from 'sharp';
import { FileStore } from '../files/file-store.js';
import { PhotosService } from '../photos/photos.service.js';

/** "denunciar abuso" under a photo: the report and a copy of the photo go to the staff. */
@Injectable()
export class ReportPhoto {
  constructor(
    private readonly pool: Pool,
    private readonly photos: PhotosService,
    private readonly files: FileStore,
  ) {}

  /** By whoever sees the photo where it is, but its owner. */
  async report(
    reporterId: string,
    photoId: string,
    reason: Reason,
    details: string,
  ): Promise<boolean> {
    const seen = await this.photos.seen(photoId, { viewerId: reporterId });
    if (!seen || seen.photo.ownerId === reporterId) return false;
    const { photo, album } = seen;
    const image = await evidenceOf(await this.files.read(photoId, 'large'));
    await inTransaction(this.pool, (transaction) =>
      reportPhoto(transaction, {
        content: photoContent(photoId, photo.ownerId, album.id),
        reporterId,
        reason,
        details,
        evidence: { title: album.title, text: photo.caption, image, lines: [] },
        genuineProfileId: '',
      }),
    );
    return true;
  }
}

/** The copy the staff look at: small enough to keep, large enough to judge. */
export function evidenceOf(photo: Buffer): Promise<Buffer> {
  return sharp(photo)
    .resize(EVIDENCE_IMAGE_SIDE, EVIDENCE_IMAGE_SIDE, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();
}

export function photoContent(photoId: string, ownerId: string, albumId: string): Content {
  return { kind: ContentKind.CONTENT_KIND_PHOTO, id: photoId, authorId: ownerId, placeId: albumId };
}

/** Sent to Moderação with whatever else the transaction writes. */
export function reportPhoto(transaction: PoolClient, report: Report): Promise<void> {
  return announce(transaction, {
    topic: REPORTS_TOPIC,
    key: contentKey(ContentKind.CONTENT_KIND_PHOTO, report.content?.id ?? ''),
    payload: Report.encode(report).finish(),
  });
}
