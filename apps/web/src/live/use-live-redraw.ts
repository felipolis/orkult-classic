'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** Notices close together become one new drawing of the page. */
const GATHER_MS = 300;
/** When Tempo real said no, such as without Redis, it is asked again after these waits. */
const REOPEN_AFTER_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

/**
 * Listens to Tempo real while the page is open: when something of the person changes, the page
 * is drawn again, with what is being typed left as it is.
 */
export function useLiveRedraw(listening: boolean): void {
  const router = useRouter();
  useEffect(() => {
    if (!listening) return;
    let gathering: ReturnType<typeof setTimeout> | undefined;
    let reopening: ReturnType<typeof setTimeout> | undefined;
    let live: EventSource | undefined;
    let failures = 0;
    const redraw = () => {
      clearTimeout(gathering);
      gathering = setTimeout(() => router.refresh(), GATHER_MS);
    };
    const open = () => {
      live = new EventSource('/live');
      live.addEventListener('notice', redraw);
      // Away too long to be told what was missed: everything is read again.
      live.addEventListener('reset', redraw);
      live.addEventListener('open', () => {
        // A new connection knows nothing of before: what came in between is read again.
        if (failures > 0) redraw();
        failures = 0;
      });
      // A fall of the network is retried by the browser itself, which says the last notice it got.
      // An answer other than "yes" closes it for good: then it is opened again here.
      live.addEventListener('error', () => {
        if (live?.readyState !== EventSource.CLOSED) return;
        const wait = REOPEN_AFTER_MS[Math.min(failures, REOPEN_AFTER_MS.length - 1)];
        failures += 1;
        reopening = setTimeout(open, wait);
      });
    };
    open();
    return () => {
      clearTimeout(gathering);
      clearTimeout(reopening);
      live?.close();
    };
  }, [listening, router]);
}

/** For a server page: nothing to show, only listening. */
export function LiveRedraw() {
  useLiveRedraw(true);
  return null;
}
