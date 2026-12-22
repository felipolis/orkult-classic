/**
 * The fields of the tabs social, contato, profissional and pessoal, and the parts of geral that
 * are not the name, birthday and place. Perfil checks what is saved against this list; the site
 * draws the forms and the profile from it. Values are stored as the ids below; each language
 * names them. Order is the order of 2008 where a capture shows it (docs/research/detalhes/09).
 */

export const TABS = ['general', 'social', 'contact', 'professional', 'personal'] as const;
export type Tab = (typeof TABS)[number];

/** Free text in one line, shown as typed. */
export const MAX_FIELD_LENGTH = 1_000;
/** "quem sou eu": up to four thousand characters [reported]. */
export const MAX_ABOUT_LENGTH = 4_000;

type Base = {
  name: string;
  tab: Tab;
  /**
   * The key that says who sees it. Fields sharing a key are shown or hidden together, as the
   * address is. A field without one is seen by whoever sees the profile.
   */
  key?: string;
};

export type FieldSpec = Base &
  (
    | { kind: 'text'; max: number }
    | { kind: 'long'; max: number }
    | { kind: 'number'; min: number; max: number }
    | { kind: 'choice'; options: readonly string[] }
    | { kind: 'choices'; options: readonly string[] }
  );

type Named<N extends string> = FieldSpec & { name: N };

const NO_ANSWER = 'no-answer';

const text = <const N extends string>(
  tab: Tab,
  name: N,
  key?: string,
): Named<N> & { kind: 'text' } => ({
  tab,
  name,
  key,
  kind: 'text',
  max: MAX_FIELD_LENGTH,
});
const long = <const N extends string>(
  tab: Tab,
  name: N,
  max = MAX_FIELD_LENGTH,
  key?: string,
): Named<N> & { kind: 'long' } => ({
  tab,
  name,
  key,
  kind: 'long',
  max,
});
/** A whole number from min to max, such as the height in centimeters. */
const number = <const N extends string>(
  tab: Tab,
  name: N,
  min: number,
  max: number,
): Named<N> & { kind: 'number' } => ({
  tab,
  name,
  kind: 'number',
  min,
  max,
});
const choice = <const N extends string, const O extends readonly string[]>(
  tab: Tab,
  name: N,
  options: O,
  key?: string,
): Named<N> & { kind: 'choice'; options: O } => ({
  tab,
  name,
  key,
  kind: 'choice',
  options,
});
const choices = <const N extends string, const O extends readonly string[]>(
  tab: Tab,
  name: N,
  options: O,
): Named<N> & { kind: 'choices'; options: O } => ({
  tab,
  name,
  kind: 'choices',
  options,
});

/** Language tags, named by the browser in each language; the list of 2008 is not known [inferred]. */
export const LANGUAGES = [
  'pt-BR',
  'pt-PT',
  'en-US',
  'en-GB',
  'es',
  'fr',
  'de',
  'it',
  'ja',
  'zh',
  'ko',
  'ru',
  'ar',
  'he',
  'hi',
  'nl',
  'pl',
  'sv',
  'tr',
  'el',
  'la',
  'eo',
] as const;

/** The years a degree may be from: as the 2012 list, ending five years ahead of 2008 [inferred]. */
const YEARS = Array.from({ length: 2013 - 1981 + 1 }, (_, index) => String(2013 - index));

const ALL = [
  // geral: what is not the name, birthday and place.
  choices('general', 'languages', LANGUAGES),
  choices('general', 'hereFor', ['friends', 'activity-partners', 'business-networking', 'dating']),
  // Asked only when "namoro" is chosen: "namoro (homens e mulheres)".
  choice('general', 'datingWith', ['men-and-women', 'men', 'women']),
  long('general', 'aboutMe', MAX_ABOUT_LENGTH),
  // "lista de presentes": for friends and relatives to know (Dec/2005), so it has a key.
  long('general', 'wishlist', MAX_FIELD_LENGTH, 'wishlist'),

  // social, in the order of the profile of January 2008.
  choice('social', 'children', [
    NO_ANSWER,
    'no',
    'yes-living-with-me',
    'yes-sometimes-visit',
    'yes-not-living-with-me',
  ]),
  choice('social', 'ethnicity', [
    NO_ANSWER,
    'african',
    'asian',
    'caucasian',
    'east-indian',
    'hispanic',
    'middle-eastern',
    'native-american',
    'pacific-islander',
    'multi-ethnic',
    'other',
  ]),
  choice('social', 'religion', [
    NO_ANSWER,
    'agnostic',
    'atheist',
    'buddhist',
    'cao-dai',
    'scientology',
    'christian-anglican',
    'christian-catholic',
    'christian-orthodox',
    'christian-other',
    'christian-protestant',
    'christian-lds',
    'bahai',
    'hindu',
    'religious-humanism',
    'jain',
    'jewish',
    'muslim',
    'neo-pagan',
    'rastafarian',
    'sikh',
    'taoist',
    'spiritual',
    'tenrikyo',
    'unitarian-universalist',
    'shinto',
    'zoroastrian',
    'other',
  ]),
  choice('social', 'politics', [
    NO_ANSWER,
    'right-conservative',
    'very-right-conservative',
    'centrist',
    'left-liberal',
    'very-left-liberal',
    'libertarian',
    'very-libertarian',
    'authoritarian',
    'very-authoritarian',
    'depends',
    'not-political',
  ]),
  choices('social', 'humor', ['campy', 'dry', 'clever', 'friendly', 'goofy', 'obscure', 'raunchy']),
  choice(
    'social',
    'sexualOrientation',
    [NO_ANSWER, 'straight', 'gay', 'bisexual', 'curious'],
    'sexualOrientation',
  ),
  choices('social', 'style', [
    'alternative',
    'casual',
    'classic',
    'contemporary',
    'designer',
    'minimal',
    'natural',
    'outdoorsy',
    'smart',
    'trendy',
    'urban',
  ]),
  choice('social', 'smoking', [
    NO_ANSWER,
    'no',
    'socially',
    'occasionally',
    'regularly',
    'heavily',
    'quitting',
    'quit',
  ]),
  choice('social', 'drinking', [
    NO_ANSWER,
    'no',
    'socially',
    'occasionally',
    'regularly',
    'heavily',
  ]),
  choice('social', 'pets', [NO_ANSWER, 'love-mine', 'zoo', 'like', 'dislike']),
  choices('social', 'living', [
    'alone',
    'partner',
    'kids',
    'friends-over',
    'roommates',
    'pets',
    'parents',
    'party-every-night',
  ]),
  text('social', 'hometown'),
  text('social', 'webPage'),
  long('social', 'passions'),
  long('social', 'sports'),
  long('social', 'activities'),
  long('social', 'books'),
  long('social', 'music'),
  long('social', 'tvShows'),
  long('social', 'movies'),
  long('social', 'cuisines'),

  // contato. The main e-mail is the account's, which Contas keeps.
  text('contact', 'otherEmails', 'otherEmails'),
  choice(
    'contact',
    'im1Service',
    ['msn', 'gtalk', 'yahoo', 'aim', 'icq', 'skype', 'jabber'],
    'im1',
  ),
  text('contact', 'im1Name', 'im1'),
  choice(
    'contact',
    'im2Service',
    ['msn', 'gtalk', 'yahoo', 'aim', 'icq', 'skype', 'jabber'],
    'im2',
  ),
  text('contact', 'im2Name', 'im2'),
  text('contact', 'homePhone', 'homePhone'),
  text('contact', 'mobilePhone', 'mobilePhone'),
  text('contact', 'address1', 'address'),
  text('contact', 'address2', 'address'),
  text('contact', 'addressCity', 'address'),
  text('contact', 'addressState', 'address'),
  text('contact', 'zip', 'address'),
  text('contact', 'addressCountry', 'address'),

  // profissional: no copy of 2008 shows it; this is the list of 2011–2012.
  choice('professional', 'education', [
    NO_ANSWER,
    'elementary',
    'high-school',
    'some-college',
    'associate',
    'bachelor',
    'master',
    'phd',
    'post-doctoral',
  ]),
  text('professional', 'highSchool'),
  text('professional', 'college', 'college'),
  text('professional', 'major', 'college'),
  choice(
    'professional',
    'degree',
    [
      'B',
      'BA',
      'BAR',
      'BAS',
      'BS',
      'CRT',
      'DDS',
      'DMA',
      'DMD',
      'DOM',
      'DVM',
      'EDD',
      'EDM',
      'EDS',
      'ENG',
      'IA',
      'JD',
      'JM',
      'JSP',
      'JSM',
      'LLB',
      'LLM',
      'MA',
      'MAR',
      'MAT',
      'MBA',
      'MD',
      'MEA',
      'MFA',
      'MLA',
      'MLS',
      'MPH',
      'MS',
      'MSD',
      'MSM',
      'MSW',
      'PHD',
      'RN',
    ],
    'college',
  ),
  choice('professional', 'year', YEARS, 'college'),
  text('professional', 'occupation'),
  choice('professional', 'industry', [
    NO_ANSWER,
    'agriculture',
    'arts',
    'construction',
    'consumer-goods',
    'corporate-services',
    'education',
    'finance',
    'government',
    'high-tech',
    'legal',
    'manufacturing',
    'media',
    'medical',
    'non-profit',
    'recreation',
    'science',
    'service',
    'transportation',
  ]),
  text('professional', 'company', 'company'),
  text('professional', 'companyWebsite', 'company'),
  text('professional', 'jobTitle'),
  long('professional', 'jobDescription'),
  text('professional', 'workEmail', 'workEmail'),
  text('professional', 'workPhone', 'workPhone'),
  long('professional', 'careerSkills'),
  long('professional', 'careerInterests'),

  // pessoal: no key, as in 2008. Filling it in shows the buttons of the crush list.
  text('personal', 'headline'),
  long('personal', 'idealMatch'),
  long('personal', 'noticeFirst'),
  number('personal', 'height', 100, 250),
  choice('personal', 'eyes', [NO_ANSWER, 'black', 'blue', 'brown', 'gray', 'green', 'hazel']),
  choice('personal', 'hair', [
    NO_ANSWER,
    'auburn',
    'black',
    'blond',
    'light-brown',
    'dark-brown',
    'red',
    'gray',
    'bald',
    'changes',
    'other',
  ]),
  choice('personal', 'build', [NO_ANSWER, 'slim', 'athletic', 'average', 'few-extra', 'large']),
  choices('personal', 'bodyArt', [
    'strategic-tattoo',
    'ear-piercing',
    'other-piercing',
    'visible-tattoo',
    'tongue-piercing',
    'belly-piercing',
  ]),
  choice('personal', 'looks', [
    NO_ANSWER,
    'beauty-contest',
    'very-attractive',
    'attractive',
    'average',
    'mirror-cracking',
  ]),
  choice('personal', 'bestFeature', [
    NO_ANSWER,
    'eyes',
    'hair',
    'lips',
    'neck',
    'arms',
    'hands',
    'chest',
    'belly-button',
    'butt',
    'legs',
    'calves',
    'feet',
    'not-listed',
  ]),
  choices('personal', 'turnOns', [
    'conviction',
    'candlelight',
    'erotica',
    'intelligence',
    'public-displays',
    'sarcasm',
    'tattoos',
    'thunderstorms',
    'piercings',
    'dancing',
    'flirting',
    'long-hair',
    'power',
    'skinny-dipping',
    'adventure',
    'money',
  ]),
  long('personal', 'turnOffs'),
  long('personal', 'firstDate'),
  long('personal', 'pastRelationships'),
  long('personal', 'fiveThings'),
  long('personal', 'inMyRoom'),
] as const;

export type ProfileField = (typeof ALL)[number];
export const FIELDS: readonly ProfileField[] = ALL;
/** Every field name: each language must name them all. */
export type FieldName = ProfileField['name'];

export const FIELD_BY_NAME: ReadonlyMap<string, ProfileField> = new Map(
  FIELDS.map((field) => [field.name, field]),
);

/** The keys of a tab, in the order of their first field. */
export function keysOf(tab: Tab): string[] {
  return [
    ...new Set(FIELDS.flatMap((field) => (field.tab === tab && field.key ? [field.key] : []))),
  ];
}

/** The fields of a tab, in order. */
export function fieldsOf(tab: Tab): ProfileField[] {
  return FIELDS.filter((field) => field.tab === tab);
}

/** A value of a choice that says nothing: it is not stored. */
export function isNoAnswer(value: string): boolean {
  return value === NO_ANSWER;
}

/**
 * What is wrong with a field as sent, or nothing. Values come as strings: one for text, number
 * and choice, any of the options for choices. Empty means not filled in.
 */
export function problemOf(name: string, values: readonly string[]): string | undefined {
  const field = FIELD_BY_NAME.get(name);
  if (!field) return 'unknown field';
  if (field.kind === 'choices') {
    if (new Set(values).size !== values.length) return 'repeated option';
    return values.every((value) => field.options.includes(value)) ? undefined : 'unknown option';
  }
  if (values.length !== 1) return 'one value';
  const [value = ''] = values;
  switch (field.kind) {
    case 'choice':
      return field.options.includes(value) ? undefined : 'unknown option';
    case 'number': {
      const number = Number(value);
      return Number.isInteger(number) && number >= field.min && number <= field.max
        ? undefined
        : 'out of range';
    }
    default:
      return value.length > field.max ? 'too long' : undefined;
  }
}
