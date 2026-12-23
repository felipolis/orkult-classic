import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '@/components/site-page.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Terms');
  return { title: t('title') };
}

/** Short terms of our own, accepted when a profile is made. */
export default async function TermsPage() {
  const t = await getTranslations('Terms');
  return (
    <SitePage title={t('title')}>
      <p>{t('study')}</p>
      <p>{t('fictional')}</p>
      <p>{t('age')}</p>
      <p>{t('respect')}</p>
      <p>{t('leave')}</p>
    </SitePage>
  );
}
