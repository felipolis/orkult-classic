import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { getAccount } from '../../account/session.ts';
import { SitePage } from '../../page/site-page.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Home');
  return { title: t('pageTitle') };
}

export default async function HomePage() {
  if (!(await getAccount())) redirect('/');
  const t = await getTranslations('Home');

  return (
    <SitePage title={t('title')}>
      <p>{t('ready')}</p>
      <p>{t('next')}</p>
    </SitePage>
  );
}
