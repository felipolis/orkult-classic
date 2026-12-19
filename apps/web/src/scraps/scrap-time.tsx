'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** Older than this, only the date is written. */
const RELATIVE_DAYS = 30;

/**
 * "16:29 (2 minutos atrás)" today, "13 out (3 dias atrás)" before, as the scraps of 2008.
 * The part in brackets moves on by itself while the page is open.
 */
export function ScrapTime({ sentAt }: { sentAt: number }) {
  const t = useTranslations('ScrapTime');
  const format = useFormatter();
  const now = useNow({ updateInterval: MINUTE_MS }).getTime();
  const sent = new Date(sentAt);
  const sameDay =
    format.dateTime(sent, { dateStyle: 'short' }) === format.dateTime(now, { dateStyle: 'short' });
  const sameYear =
    format.dateTime(sent, { year: 'numeric' }) === format.dateTime(now, { year: 'numeric' });
  const when = sameDay
    ? format.dateTime(sent, { hour: '2-digit', minute: '2-digit' })
    : t(sameYear ? 'dayMonth' : 'dayMonthYear', {
        day: format.dateTime(sent, { day: 'numeric' }),
        month: format.dateTime(sent, { month: 'short' }).replace('.', ''),
        year: format.dateTime(sent, { year: 'numeric' }),
      });
  const ago = Math.max(0, now - sentAt);
  const relative =
    ago < MINUTE_MS
      ? t('justNow')
      : ago < HOUR_MS
        ? t('minutesAgo', { count: Math.floor(ago / MINUTE_MS) })
        : ago < DAY_MS
          ? t('hoursAgo', { count: Math.floor(ago / HOUR_MS) })
          : ago < RELATIVE_DAYS * DAY_MS
            ? t('daysAgo', { count: Math.floor(ago / DAY_MS) })
            : undefined;

  return (
    <time dateTime={sent.toISOString()}>
      {when}
      {relative && ` (${relative})`}
    </time>
  );
}
