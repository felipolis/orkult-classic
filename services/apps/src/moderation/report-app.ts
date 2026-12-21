import { Injectable } from '@nestjs/common';
import { contentKey, REPORTS_TOPIC } from '@orkult/contracts/moderation-rules';
import { ContentKind, type Reason, Report } from '@orkult/contracts/reports';
import { announce, inTransaction } from '@orkult/service-kit';
import { Pool } from 'pg';
import { CatalogService } from '../catalog/catalog.service.js';

/**
 * "denunciar" on an app. Only an app in the directory can be reported: one not approved is seen
 * by nobody but its developer, who does not report their own. The copy with the case is its card
 * and where it lives, since what it shows is on its developer's site.
 */
@Injectable()
export class ReportApp {
  constructor(
    private readonly pool: Pool,
    private readonly catalog: CatalogService,
  ) {}

  async report(reporterId: string, appId: string, reason: Reason, details: string) {
    const app = await this.catalog.find(appId);
    if (app?.state !== 'approved' || app.developer_id === reporterId) return false;
    const content = {
      kind: ContentKind.CONTENT_KIND_APP,
      id: appId,
      authorId: app.developer_id ?? '',
      placeId: '',
    };
    const report: Report = {
      content,
      reporterId,
      reason,
      details,
      evidence: {
        title: app.title,
        text: [
          `Por ${app.author}`,
          app.description,
          `Cartão: ${app.card_url}`,
          `Página do app: ${app.canvas_url}`,
          app.profile_url && `Caixa do perfil: ${app.profile_url}`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        image: Buffer.alloc(0),
        lines: [],
      },
      genuineProfileId: '',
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
