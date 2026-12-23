/** Rules about communities that the site and Comunidades check alike. */

/**
 * The 28 categories of 2008 ("there were 28 categories", orkut trends, 25/03/2008). The names of
 * ten come from that post: activities, alumni_schools, family_home, fashion_beauty, individuals,
 * music, other, recreation_sports, romance_relationships, science_history; "Cidades e Bairros"
 * from a paper of 2009. The other 17 are as remembered [inferred].
 */
export const CATEGORIES = [
  'activities',
  'alumni_schools',
  'arts_entertainment',
  'automotive',
  'business',
  'cities_neighborhoods',
  'companies',
  'computers_internet',
  'countries_regional',
  'cultures_community',
  'family_home',
  'fashion_beauty',
  'food_drink_wine',
  'games',
  'gay_lesbian_bi',
  'government_politics',
  'health_wellness_fitness',
  'hobbies_crafts',
  'individuals',
  'music',
  'other',
  'pets_animals',
  'recreation_sports',
  'religion_beliefs',
  'romance_relationships',
  'schools_education',
  'science_history',
  'travel',
] as const;
export type Category = (typeof CATEGORIES)[number];

/** The lengths of the community's form [inferred: the 2008 form shows the fields, not their limits]. */
export const MAX_NAME_LENGTH = 70;
export const MAX_DESCRIPTION_LENGTH = 2_000;
export const MAX_DOMAIN_LENGTH = 100;
/** The photo of a community, as that of a profile. */
export const MAX_COMMUNITY_PHOTO_BYTES = 500 * 1024;

/** "até 10 moderadores" (Help 48518, mar/2008). */
export const MAX_MODERATORS = 10;
/** "Community co-owners" (title in the help of out/2008); two, as told of them later [inferred]. */
export const MAX_CO_OWNERS = 2;
/** "accept or decline up to 15 membership requests in one step" (Help 16601). */
export const REQUESTS_PER_PAGE = 15;
/** Friends invited to a community at once [inferred]. */
export const MAX_INVITED = 50;
/** "Once there are fewer than 9 related communities, an add button will appear" (Help 13643). */
export const MAX_RELATED = 9;
/** "You can enter up to 30 characters in the text box" (Help 75668). */
export const MAX_NEWS_KEYWORDS_LENGTH = 30;
/** Communities a person is in [inferred]. */
export const MAX_MEMBERSHIPS = 1_000;
/** "mensagem para os membros" only while the community has fewer members than this (help 11723, 2008). */
export const MEMBERS_MESSAGE_LIMIT = 1_000;
/** Against robots: communities created by one person in a day [inferred]. */
export const CREATED_PER_DAY = 20;

/** The forum [inferred: the limits of 2008 are not known]. */
export const MAX_TOPIC_TITLE_LENGTH = 100;
export const MAX_POST_LENGTH = 2_048;
/** Posts by one person in a minute, against floods [inferred]. */
export const POSTS_PER_MINUTE = 10;
export const TOPICS_PER_PAGE = 20;
export const POSTS_PER_PAGE = 10;

/** Polls: 30 answers (Help 60493); the lengths are inferred. */
export const MAX_QUESTION_LENGTH = 200;
export const MAX_POLL_DESCRIPTION_LENGTH = 1_000;
export const MAX_POLL_COMMENT_LENGTH = 1_024;
export const POLL_COMMENTS_PER_PAGE = 10;
/** An image beside an answer: the form makes it small before sending it. */
export const MAX_POLL_IMAGE_BYTES = 100 * 1024;
export const MAX_OPTION_LENGTH = 100;
export const MIN_POLL_OPTIONS = 2;
export const MAX_POLL_OPTIONS = 30;

/** Events [inferred]. */
export const MAX_EVENT_TITLE_LENGTH = 100;
export const MAX_EVENT_DESCRIPTION_LENGTH = 1_000;
export const MAX_PLACE_LENGTH = 200;

/** Lists of the site: members, communities, polls, events. */
export const PER_PAGE = 20;
/** "minhas comunidades (18)": a grid of 3 × 2 on the home (captures of 2008); the profile alike [inferred]. */
export const COMMUNITIES_BOX_SIZE = 6;
/** The members on the community's page, as the friends box [inferred]. */
export const MEMBERS_BOX_SIZE = 9;
/** What the community's page shows of each section [inferred]. */
export const TOPICS_ON_PAGE = 5;
export const POLLS_ON_PAGE = 3;
export const EVENTS_ON_PAGE = 3;

/** The link of a validated community: how long it works, and how many a person asks in a day. */
export const VALIDATION_LIFETIME_HOURS = 24;
export const VALIDATIONS_PER_DAY = 10;
