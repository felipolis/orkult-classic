/** The two views of an app: its whole page, and its box on a profile. */
export type ViewName = 'canvas' | 'profile';

/**
 * A view opened by Apps: where the frame goes, the only origin it may answer from, and the token
 * the page calls with for it.
 */
export type OpenedFrame = { frameUrl: string; origin: string; token: string };
