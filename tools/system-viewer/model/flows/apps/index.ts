import appActivity from './app-activity.ts';
import approveApp from './approve-app.ts';
import installApp from './install-app.ts';
import openApp from './open-app.ts';
import xisOuBolaMove from './xis-ou-bola-move.ts';

export const flows = [installApp, openApp, xisOuBolaMove, appActivity, approveApp];
