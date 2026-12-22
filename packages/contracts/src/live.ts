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

/** What a page draws again: the number or list of its person that changed. */
const CHANGES = ['scraps', 'testimonials', 'questions', 'updates', 'messages', 'events'] as const;

export type LiveNotice =
  | { changed: (typeof CHANGES)[number] }
  /** A conversation has a new line: the chat asks for what came after the last one it has. */
  | { changed: 'chat'; with: string }
  /** Someone of the chat list came on, went off or changed how they show. */
  | { changed: 'presence' };

const USER_ID = /^[1-9]\d{0,18}$/;

export function readLiveNotice(text: string): LiveNotice | undefined {
  try {
    const notice = JSON.parse(text) as { changed?: unknown; with?: unknown };
    if (notice.changed === 'presence') return { changed: 'presence' };
    if (notice.changed === 'chat') {
      return typeof notice.with === 'string' && USER_ID.test(notice.with)
        ? { changed: 'chat', with: notice.with }
        : undefined;
    }
    const changed = CHANGES.find((each) => each === notice.changed);
    return changed ? { changed } : undefined;
  } catch {
    return undefined;
  }
}

/** The notices that draw the page again; the chat follows the others by itself. */
export function redrawsPage(notice: LiveNotice): boolean {
  return notice.changed !== 'chat' && notice.changed !== 'presence';
}
