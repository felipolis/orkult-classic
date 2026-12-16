import openHomeUpdates from './open-home-updates.ts';
import friendUpdateFanout from './friend-update-fanout.ts';
import siteNotice from './site-notice.ts';
import emailLimit from './email-limit.ts';

export const flows = [openHomeUpdates, friendUpdateFanout, siteNotice, emailLimit];
