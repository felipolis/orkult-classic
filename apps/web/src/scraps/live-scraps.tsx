'use client';

import { useLiveRedraw } from '../live/use-live-redraw.ts';

/** How many scraps there are. On one's own page, a scrap that arrives or goes draws it again. */
export function LiveScraps({ total, listening }: { total: number; listening: boolean }) {
  useLiveRedraw(listening);
  return <span data-scrap-count>{total}</span>;
}
