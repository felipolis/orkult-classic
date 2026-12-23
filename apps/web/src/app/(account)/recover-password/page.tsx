import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '@/components/site-page.tsx';
import { RecoverPasswordForm } from '@/features/account/recover-password-form.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('RecoverPassword');
  return { title: t('title') };
}

export default async function RecoverPasswordPage() {
  const t = await getTranslations('RecoverPassword');

  return (
    <SitePage title={t('title')}>
      <RecoverPasswordForm />
    </SitePage>
  );
}
