import 'server-only';
import { type NotificationsServer, NotificationsService } from '@orkult/contracts/notifications';
import { lazyService } from './connect.ts';
import { readSettings } from './settings.ts';

/** The Notificações service: the updates of friends, and the choices about them and e-mail. */
export const notifications = lazyService<NotificationsServer>(
  NotificationsService,
  () => readSettings().NOTIFICATIONS_ADDRESS,
);
