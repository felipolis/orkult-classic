import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SignUpForm } from '../../account/sign-up-form.tsx';
import { SitePage } from '../../page/site-page.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Join');
  return { title: t('title') };
}

export default async function JoinPage() {
  const t = await getTranslations('Join');

  return (
    <SitePage title={t('title')}>
      <SignUpForm />
    </SitePage>
  );
}
