import type { ViewName } from './frame-types.ts';

/** How tall each view starts, and how far an app may make it grow or shrink, in pixels. */
export const FRAME_HEIGHTS: Record<ViewName, { start: number; least: number; most: number }> = {
  // The box of 2008: 280 pixels, up to 500.
  profile: { start: 280, least: 50, most: 500 },
  // Inferred: the whole page grows with what the app shows.
  canvas: { start: 600, least: 200, most: 4_000 },
};
