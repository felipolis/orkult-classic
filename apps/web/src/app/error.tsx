'use client';

import { useTranslations } from 'next-intl';
import { PageLayout } from '../page/page-layout.tsx';

/** When a service does not answer. The title is the one Orkut itself showed. */
export default function ErrorPage() {
  const t = useTranslations('Error');

  return (
    <PageLayout title="Bad, bad server. No donut for you.">
      <p>{t('explanation')}</p>
      <p>
        <a href="/">{t('back')}</a>
      </p>
    </PageLayout>
  );
}
