import { type AppListed, AppsAnnouncement } from '@orkult/contracts/apps-events';
import { announce } from '@orkult/service-kit';
import type { PoolClient } from 'pg';
import type { AppRow } from './app-row.js';

/**
 * Tells Busca an app is in the directory, as it now is, with a version above every copy told
 * before.
 */
export async function announceListed(transaction: PoolClient, app: AppRow): Promise<void> {
  const { rows } = await transaction.query<{ version: string }>(
    `UPDATE apps SET search_version = nextval('search_versions') WHERE id = $1
     RETURNING search_version::text AS version`,
    [app.id],
  );
  await announce(transaction, {
    topic: 'apps',
    key: app.id,
    payload: AppsAnnouncement.encode({
      announcement: { $case: 'listed', value: listedOf(app, Number(rows[0]?.version)) },
    }).finish(),
  });
}

/** Tells Busca an app left the directory, and Notificações to take back what it posted. */
export async function announceUnlisted(transaction: PoolClient, appId: string): Promise<void> {
  await announce(transaction, {
    topic: 'apps',
    key: appId,
    payload: AppsAnnouncement.encode({
      announcement: { $case: 'unlisted', value: { appId } },
    }).finish(),
  });
}

/** What Busca keeps of an app in the directory. */
export function listedOf(app: AppRow, version: number): AppListed {
  return {
    appId: app.id,
    title: app.title,
    author: app.author,
    description: app.description,
    thumbnailUrl: app.thumbnail_url,
    version,
  };
}
