import 'server-only';
import type { AddedApp } from '@orkult/contracts/apps';
import { cache } from 'react';
import { apps } from '../server/apps.ts';

/**
 * Someone's apps in their order, as the viewer may see them: all of them on one's own pages, and
 * only those on the profile on another's. Asked once per page; without Apps the page still shows,
 * without its apps.
 */
export const addedApps = cache(
  async (ownerId: string, viewerId: string): Promise<AddedApp[] | undefined> => {
    try {
      const { apps: added } = await apps().listAdded({ ownerId, viewerId });
      return added;
    } catch {
      return undefined;
    }
  },
);
