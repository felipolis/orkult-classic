import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { RecoverPasswordForm } from '../../account/recover-password-form.tsx';
import { SitePage } from '../../page/site-page.tsx';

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
