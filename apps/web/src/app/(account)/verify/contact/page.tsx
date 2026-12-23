import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '@/components/site-page.tsx';
import { ConfirmContactForm } from '@/features/account/confirm-contact-form.tsx';
import { getAccount } from '@/features/account/session.ts';
import { WhatNext } from '@/features/account/what-next.tsx';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('ContactEmail'))('title') };
}

/** Where the link of a new main e-mail leads. It works only for whoever asked, signed in. */
export default async function VerifyContactPage({ searchParams }: PageProps<'/verify/contact'>) {
  const t = await getTranslations('ContactEmail');
  const { t: token } = await searchParams;
  return (
    <SitePage title={t('title')}>
      {(await getAccount()) ? (
        <ConfirmContactForm token={String(token ?? '')} />
      ) : (
        <WhatNext said={t('signInFirst')} next={t('signIn')} href="/" />
      )}
    </SitePage>
  );
}
