import { OrkultName } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '@/components/site-page.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('About');
  return { title: t('title') };
}

export default async function AboutPage() {
  const t = await getTranslations('About');

  return (
    <SitePage title={<OrkultName />}>
      <p>{t.rich('tribute', { orkult: () => <OrkultName /> })}</p>
      <p>{t('inside')}</p>
      <p>{t('independent')}</p>
      <p>{t('enjoy')}</p>
    </SitePage>
  );
}
