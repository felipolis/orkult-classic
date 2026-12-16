import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { VisitorPage } from '../visitor/visitor-page.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('NotFound');
  return { title: t('title') };
}

export default async function NotFoundPage() {
  const t = await getTranslations('NotFound');

  return (
    <VisitorPage title={t('title')}>
      <p>{t('explanation')}</p>
      <p>
        <a href="/">{t('back')}</a>
      </p>
    </VisitorPage>
  );
}
