/** Rules about apps that the site and Apps check alike. The source of each is beside it. */

/** "poderá acrescentar até 25 aplicativos" (blog do orkut, 10/07/2008). */
export const MAX_APPS = 25;
/** Only the first three show open on the profile; the others come folded (Developer's Guide). */
export const OPEN_ON_PROFILE = 3;
/** "three activity stream updates per application per user per day" (Developer's Guide, 2008). */
export const ACTIVITIES_PER_DAY = 3;
/** requestSendMessage: ten a person a day, all apps together (blog de desenvolvedores, 06/2008). */
export const APP_MESSAGES_PER_DAY = 10;
/** AppData: 10 KB a person an app (blog de desenvolvedores, 03/2008). */
export const MAX_APP_DATA_BYTES = 10 * 1024;
/** A key of AppData. Inferred. */
export const MAX_APP_DATA_KEY = 64;
/** What a key of AppData may be: letters, digits, "_", "." and "-". Inferred. */
export const APP_DATA_KEY = new RegExp(`^[\\w.-]{1,${MAX_APP_DATA_KEY}}$`);
/** Keys read at once. Inferred. */
export const MAX_APP_DATA_KEYS = 100;
/** The description in the directory (Anatomy of an orkut Application). */
export const MAX_APP_DESCRIPTION = 300;
/** Inferred: as long as a community's name. */
export const MAX_APP_TITLE = 100;
/** Inferred: as long as a scrap. */
export const MAX_REVIEW_COMMENT = 1_024;
/** Inferred, like the activity's title: one line in the updates. */
export const MAX_ACTIVITY_TITLE = 200;
/** "mais popular" a page at a time, as the directory of Oct/2008 showed. Inferred. */
export const DIRECTORY_PAGE = 10;
/** "três diferentes apps que seus amigos adicionaram" (blog do orkut, 28/10/2008). */
export const FROM_FRIENDS = 3;
/** "adições mais recentes". Inferred. */
export const NEWEST = 5;
/** How long a view's token lets an app act for the person. */
export const TOKEN_HOURS = 1;
/** Apps one developer keeps, approved or not. Inferred. */
export const APPS_PER_DEVELOPER = 25;
/** Recipients of one message of an app: as many as the day allows. */
export const MAX_APP_MESSAGE_RECIPIENTS = APP_MESSAGES_PER_DAY;

/** Apps waiting that the panel shows, the oldest; the others come as these are decided. */
export const PENDING_APPS_SHOWN = 50;
