'use client';

import { useTranslations } from 'next-intl';
import { PageLayout, TextFrame } from '@/components/page-layout.tsx';

/** When a service does not answer. The title is the one Orkut itself showed. */
export default function ErrorPage() {
  const t = useTranslations('Error');

  return (
    <PageLayout>
      <TextFrame title="Bad, bad server. No donut for you.">
        <p>{t('explanation')}</p>
        <p>
          <a href="/">{t('back')}</a>
        </p>
      </TextFrame>
    </PageLayout>
  );
}
