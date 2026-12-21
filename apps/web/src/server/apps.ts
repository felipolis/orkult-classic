import 'server-only';
import { type AppsServer, AppsService } from '@orkult/contracts/apps';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Apps service: the directory, who added which app, and what apps may read and do. */
export const apps = lazyService<AppsServer>(AppsService, () => readSettings().APPS_ADDRESS);
