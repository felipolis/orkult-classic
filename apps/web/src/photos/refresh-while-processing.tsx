'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/** How often the page asks again, and for how long at most, while Mídia makes the photos. */
const EVERY_MS = 2_000;
const AT_MOST = 30;

/** While photos are still being made, the album asks again until they are there. */
export function RefreshWhileProcessing({ waiting }: { waiting: number }) {
  const router = useRouter();
  useEffect(() => {
    if (waiting === 0) return;
    let asked = 0;
    const timer = setInterval(() => {
      asked += 1;
      if (asked > AT_MOST) clearInterval(timer);
      else router.refresh();
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [waiting, router]);
  return null;
}
