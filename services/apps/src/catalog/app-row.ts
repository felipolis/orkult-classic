import { type AppCard, AppState } from '@orkult/contracts/apps';

/** An app as its row keeps it. */
export type AppRow = {
  id: string;
  /** Null once the developer left Orkult. */
  developer_id: string | null;
  card_url: string;
  title: string;
  author: string;
  description: string;
  thumbnail_url: string;
  screenshot_url: string;
  canvas_url: string;
  profile_url: string;
  state: StateName;
  refusal: string;
  draft: ReadCard | null;
  sent_at: Date;
  users: number;
  rating_sum: number;
  ratings: number;
};

export const APP_COLUMNS = `a.id, a.developer_id, a.card_url, a.title, a.author, a.description,
  a.thumbnail_url, a.screenshot_url, a.canvas_url, a.profile_url, a.state, a.refusal, a.draft,
  a.sent_at, a.users, a.rating_sum, a.ratings`;

/** What a card says of its app, as the card reader made it. */
export type ReadCard = {
  title: string;
  author: string;
  description: string;
  thumbnailUrl: string;
  screenshotUrl: string;
  canvasUrl: string;
  profileUrl: string;
};

export type StateName = 'pending' | 'approved' | 'refused' | 'taken_down';

const STATES: Record<StateName, AppState> = {
  pending: AppState.APP_STATE_PENDING,
  approved: AppState.APP_STATE_APPROVED,
  refused: AppState.APP_STATE_REFUSED,
  taken_down: AppState.APP_STATE_TAKEN_DOWN,
};

/**
 * Whether this person may see the app at all: everyone an approved one, and its developer one
 * still waiting or refused, which they try out as anyone would. One taken down, nobody.
 */
export function visibleTo(app: AppRow, userId: string): boolean {
  return app.state === 'approved' || (app.state !== 'taken_down' && app.developer_id === userId);
}

export function cardOf(app: AppRow): AppCard {
  return {
    appId: app.id,
    title: app.title,
    author: app.author,
    description: app.description,
    thumbnailUrl: app.thumbnail_url,
    screenshotUrl: app.screenshot_url,
    // Tenths of a star.
    rating: app.ratings === 0 ? 0 : Math.round((app.rating_sum * 10) / app.ratings),
    ratings: app.ratings,
    users: app.users,
    developerId: app.developer_id ?? '',
    state: STATES[app.state],
  };
}

/** The columns a card fills, in the order of CARD_VALUES. */
export const CARD_COLUMNS =
  'title, author, description, thumbnail_url, screenshot_url, canvas_url, profile_url';

export function cardValues(card: ReadCard): string[] {
  return [
    card.title,
    card.author,
    card.description,
    card.thumbnailUrl,
    card.screenshotUrl,
    card.canvasUrl,
    card.profileUrl,
  ];
}
