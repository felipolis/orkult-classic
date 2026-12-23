/** Rules about profiles and friends that the site and the services check alike. */

/** Orkut was only for people of 18 or more. */
export const MIN_AGE = 18;
export const OLDEST_BIRTH_YEAR = 1900;

export const MAX_NAME_LENGTH = 40;
export const MAX_PLACE_LENGTH = 60;
/** The status line, as the Help of June 2008 says. */
export const MAX_STATUS_LENGTH = 140;

/** Karma: each category from 0 to 3, shown as three icons. */
export const MAX_KARMA = 3;
/** Karma shows only once this many people rated, so nobody can tell who gave what. */
export const KARMA_SHOWN_FROM = 3;

/** "Seus visitantes recentes": ten since November 2007, each once. */
export const RECENT_VISITORS = 10;
/** Visits are kept this long to find the recent visitors. */
export const VISITS_KEPT_DAYS = 30;
/** "Semana passada" in the profile views: the days up to yesterday [inferred]. */
export const LAST_WEEK_DAYS = 7;

/** A teaser, in the sender's words or a ready one [inferred: the limit of 2008 is not known]. */
export const MAX_TEASER_LENGTH = 200;
/** Teasers from one person to the same person, at most one in this many hours [inferred]. */
export const TEASER_EVERY_HOURS = 24;

/** "até 5 sites", as the blog of July 2007 says. */
export const MAX_FEEDS = 5;
/** Feed items shown on its page [inferred: the number of 2008 is not known]. */
export const FEED_ITEMS_SHOWN = 10;
/** Tries to add a feed in a day; each one makes Perfil fetch an address [inferred]. */
export const FEED_TRIES_PER_DAY = 20;

/** The photo as sent, before it is stored again. */
export const MAX_PHOTO_BYTES = 500 * 1024;

export const MAX_FRIENDS = 1_000;
/** "próximos aniversários": how far ahead, today included [inferred: 2008 does not say]. */
export const UPCOMING_BIRTHDAY_DAYS = 30;
/** …and how many, the nearest first [inferred: the captures show a row of a few]. */
export const UPCOMING_BIRTHDAYS_SHOWN = 4;
export const FRIENDS_PER_PAGE = 20;
/** The list of fans: as the friends' [inferred]. */
export const FANS_PER_PAGE = FRIENDS_PER_PAGE;
export const FRIENDS_BOX_SIZE = 9;
export const MAX_GROUPS = 30;
export const MAX_GROUP_NAME_LENGTH = 40;
export const MAX_REQUEST_MESSAGE_LENGTH = 100;
export const REQUEST_LIFETIME_DAYS = 30;
/** Against robots: people one person may ask to be friends in a day [inferred]. */
export const REQUESTS_PER_DAY = 100;
/** Requests waiting that the home shows, the newest; the others come as these are answered [inferred]. */
export const REQUESTS_SHOWN = 100;
/** A request in the "spam" folder goes by itself after this long, as scraps and messages do. */
export const SPAM_DAYS = 30;
export const INVITATIONS_PER_DAY = 20;
/** What may go with invitations [inferred: the limit of 2008 is not known]. */
export const MAX_INVITATION_MESSAGE_LENGTH = 300;
/** People in the list of bookmarks [inferred]. */
export const MAX_BOOKMARKS = 1_000;

/** The countries of ISO 3166-1. Their names come from the browser's own list, in each language. */
export const countries = [
  'AD',
  'AE',
  'AF',
  'AG',
  'AI',
  'AL',
  'AM',
  'AO',
  'AQ',
  'AR',
  'AS',
  'AT',
  'AU',
  'AW',
  'AX',
  'AZ',
  'BA',
  'BB',
  'BD',
  'BE',
  'BF',
  'BG',
  'BH',
  'BI',
  'BJ',
  'BL',
  'BM',
  'BN',
  'BO',
  'BQ',
  'BR',
  'BS',
  'BT',
  'BV',
  'BW',
  'BY',
  'BZ',
  'CA',
  'CC',
  'CD',
  'CF',
  'CG',
  'CH',
  'CI',
  'CK',
  'CL',
  'CM',
  'CN',
  'CO',
  'CR',
  'CU',
  'CV',
  'CW',
  'CX',
  'CY',
  'CZ',
  'DE',
  'DJ',
  'DK',
  'DM',
  'DO',
  'DZ',
  'EC',
  'EE',
  'EG',
  'EH',
  'ER',
  'ES',
  'ET',
  'FI',
  'FJ',
  'FK',
  'FM',
  'FO',
  'FR',
  'GA',
  'GB',
  'GD',
  'GE',
  'GF',
  'GG',
  'GH',
  'GI',
  'GL',
  'GM',
  'GN',
  'GP',
  'GQ',
  'GR',
  'GS',
  'GT',
  'GU',
  'GW',
  'GY',
  'HK',
  'HM',
  'HN',
  'HR',
  'HT',
  'HU',
  'ID',
  'IE',
  'IL',
  'IM',
  'IN',
  'IO',
  'IQ',
  'IR',
  'IS',
  'IT',
  'JE',
  'JM',
  'JO',
  'JP',
  'KE',
  'KG',
  'KH',
  'KI',
  'KM',
  'KN',
  'KP',
  'KR',
  'KW',
  'KY',
  'KZ',
  'LA',
  'LB',
  'LC',
  'LI',
  'LK',
  'LR',
  'LS',
  'LT',
  'LU',
  'LV',
  'LY',
  'MA',
  'MC',
  'MD',
  'ME',
  'MF',
  'MG',
  'MH',
  'MK',
  'ML',
  'MM',
  'MN',
  'MO',
  'MP',
  'MQ',
  'MR',
  'MS',
  'MT',
  'MU',
  'MV',
  'MW',
  'MX',
  'MY',
  'MZ',
  'NA',
  'NC',
  'NE',
  'NF',
  'NG',
  'NI',
  'NL',
  'NO',
  'NP',
  'NR',
  'NU',
  'NZ',
  'OM',
  'PA',
  'PE',
  'PF',
  'PG',
  'PH',
  'PK',
  'PL',
  'PM',
  'PN',
  'PR',
  'PS',
  'PT',
  'PW',
  'PY',
  'QA',
  'RE',
  'RO',
  'RS',
  'RU',
  'RW',
  'SA',
  'SB',
  'SC',
  'SD',
  'SE',
  'SG',
  'SH',
  'SI',
  'SJ',
  'SK',
  'SL',
  'SM',
  'SN',
  'SO',
  'SR',
  'SS',
  'ST',
  'SV',
  'SX',
  'SY',
  'SZ',
  'TC',
  'TD',
  'TF',
  'TG',
  'TH',
  'TJ',
  'TK',
  'TL',
  'TM',
  'TN',
  'TO',
  'TR',
  'TT',
  'TV',
  'TW',
  'TZ',
  'UA',
  'UG',
  'UM',
  'US',
  'UY',
  'UZ',
  'VA',
  'VC',
  'VE',
  'VG',
  'VI',
  'VN',
  'VU',
  'WF',
  'WS',
  'YE',
  'YT',
  'ZA',
  'ZM',
  'ZW',
] as const;
