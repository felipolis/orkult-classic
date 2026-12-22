'use client';

import { useTimeZoneCookie } from '@orkult/ui';
import { useRouter } from 'next/navigation';

/** Tells the panel the time zone of this browser. */
export function TimeZoneCookie({ used }: { used: string }) {
  const router = useRouter();
  useTimeZoneCookie(used, router.refresh);
  return null;
}
