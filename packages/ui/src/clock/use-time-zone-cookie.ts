'use client';

import { TIME_ZONE_COOKIE } from '@orkult/contracts/account-rules';
import { useEffect } from 'react';

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1_000;

/**
 * Tells the server the time zone of this browser, the first time and whenever it changes, and
 * asks for the page again only if its times were written for another zone. It compares with
 * what it told before, not with what the page used: a zone the server cannot use is told once.
 */
export function useTimeZoneCookie(used: string, drawAgain: () => void): void {
  useEffect(() => {
    const own = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!own) return;
    void (async () => {
      if ((await cookieStore.get(TIME_ZONE_COOKIE))?.value === own) return;
      await cookieStore.set({
        name: TIME_ZONE_COOKIE,
        value: own,
        expires: Date.now() + ONE_YEAR_MS,
        path: '/',
        sameSite: 'lax',
      });
      if (used !== own) drawAgain();
    })();
  }, [used, drawAgain]);
}
