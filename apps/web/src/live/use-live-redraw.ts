'use client';

import { redrawsPage } from '@orkult/contracts/live';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { listenLive } from './live-connection.ts';

/** Notices close together become one new drawing of the page. */
const GATHER_MS = 300;

/**
 * Listens to Tempo real while the page is open: when something of the person changes, the page
 * is drawn again, with what is being typed left as it is. The chat's notices are the chat's.
 */
export function useLiveRedraw(listening: boolean): void {
  const router = useRouter();
  useEffect(() => {
    if (!listening) return;
    let gathering: ReturnType<typeof setTimeout> | undefined;
    const stop = listenLive((event) => {
      if (event.kind === 'notice' && !redrawsPage(event.notice)) return;
      clearTimeout(gathering);
      gathering = setTimeout(() => router.refresh(), GATHER_MS);
    });
    return () => {
      clearTimeout(gathering);
      stop();
    };
  }, [listening, router]);
}

/** For a server page: nothing to show, only listening. */
export function LiveRedraw() {
  useLiveRedraw(true);
  return null;
}
