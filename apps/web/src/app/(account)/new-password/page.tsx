import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '@/components/site-page.tsx';
import { NewPasswordForm } from '@/features/account/new-password-form.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('NewPassword');
  return { title: t('title') };
}

export default async function NewPasswordPage({ searchParams }: PageProps<'/new-password'>) {
  const t = await getTranslations('NewPassword');
  const { t: token } = await searchParams;
  return (
    <SitePage title={t('title')}>
      <NewPasswordForm token={String(token ?? '')} />
    </SitePage>
  );
}
