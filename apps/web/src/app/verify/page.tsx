import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ConfirmForm } from '../../account/confirm-form.tsx';
import { SitePage } from '../../page/site-page.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Verify');
  return { title: t('title') };
}

export default async function VerifyPage({ searchParams }: PageProps<'/verify'>) {
  const t = await getTranslations('Verify');
  const { t: token } = await searchParams;
  return (
    <SitePage title={t('title')}>
      <ConfirmForm token={String(token ?? '')} />
    </SitePage>
  );
}
