/**
 * The live notices: Recados writes them, Tempo real takes them to the open pages. A
 * notice only says what changed, never the new value: the page asks the service that owns it.
 */

/** Each person's channel in Redis: a stream that keeps the latest notices, and a pub/sub channel of the same name. */
export function liveChannel(userId: string): string {
  return `live:${userId}`;
}

/** The stream keeps at least this many notices… */
export const LIVE_KEEP_COUNT = 200;
/** …for this long after the last one, so a page that lost its connection gets what it missed. */
export const LIVE_KEEP_SECONDS = 10 * 60;

const CHANGES = ['scraps', 'testimonials', 'updates', 'messages'] as const;

export type LiveNotice = { changed: (typeof CHANGES)[number] };

export function readLiveNotice(text: string): LiveNotice | undefined {
  try {
    const notice = JSON.parse(text) as Partial<LiveNotice>;
    const changed = CHANGES.find((each) => each === notice.changed);
    return changed ? { changed } : undefined;
  } catch {
    return undefined;
  }
}
