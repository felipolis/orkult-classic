'use client';

import { useTimeZoneCookie } from '@orkult/ui';
import { useRouter } from 'next/navigation';
import { useTimeZone } from 'next-intl';

/** Tells the site the time zone of this browser. */
export function TimeZoneCookie() {
  const router = useRouter();
  useTimeZoneCookie(useTimeZone() ?? '', router.refresh);
  return null;
}
