'use client';

import { SCRAP_PAGE_SIZES } from '@orkult/contracts/scrap-rules';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

/** "Ver 10 recados": the page starts again from the newest, with the size chosen. */
export function PageSize({ current }: { current: number }) {
  const t = useTranslations('Scraps');
  const router = useRouter();
  const path = usePathname();
  const uid = useSearchParams().get('uid');
  return (
    <select
      aria-label={t('pageSize')}
      value={current}
      onChange={(event) => {
        const query = new URLSearchParams({ ...(uid ? { uid } : {}), size: event.target.value });
        router.push(`${path}?${query}`);
      }}
    >
      {SCRAP_PAGE_SIZES.map((size) => (
        <option key={size} value={size}>
          {t('show', { count: size })}
        </option>
      ))}
    </select>
  );
}
