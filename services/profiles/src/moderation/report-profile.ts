import { Injectable } from '@nestjs/common';
import { contentKey, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { ContentKind, Reason, Report } from '@orkult/contracts/reports';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { PhotoStore } from '../photos/photo-store.js';

/** "denunciar abuso" on a profile: the report and a copy of the profile go to the staff. */
@Injectable()
export class ReportProfile {
  constructor(
    private readonly pool: Pool,
    private readonly photos: PhotoStore,
  ) {}

  async report(
    reporterId: string,
    profileId: string,
    reason: Reason,
    details: string,
  ): Promise<boolean> {
    if (reporterId === profileId) return false;
    const { rows } = await this.pool.query<{ name: string; about: string; photo: string | null }>(
      `SELECT first_name || ' ' || last_name AS name, photo,
              coalesce((SELECT array_to_string("values", E'\\n') FROM fields
                        WHERE user_id = general.user_id AND name = 'aboutMe'), '') AS about
       FROM general WHERE user_id = $1 AND NOT removed`,
      [profileId],
    );
    const profile = rows[0];
    if (!profile) return false;
    // Read before the transaction: the bucket may take a moment.
    const image = profile.photo ? await this.photos.read(profile.photo) : undefined;

    const content = {
      kind: ContentKind.CONTENT_KIND_PROFILE,
      id: profileId,
      authorId: profileId,
      placeId: '',
    };
    const report: Report = {
      content,
      reporterId,
      reason,
      details,
      evidence: {
        title: profile.name,
        text: profile.about,
        image: image ?? Buffer.alloc(0),
        lines: [],
      },
      // Whoever says the profile pretends to be them is, logged in, the true one.
      genuineProfileId: reason === Reason.REASON_IMPERSONATION ? reporterId : '',
    };
    await inTransaction(this.pool, (transaction) =>
      announce(transaction, {
        topic: REPORTS_TOPIC,
        key: contentKey(content.kind, content.id),
        payload: Report.encode(report).finish(),
      }),
    );
    return true;
  }
}
