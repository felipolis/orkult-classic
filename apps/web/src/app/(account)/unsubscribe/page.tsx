import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '@/components/site-page.tsx';
import { UnsubscribeForm } from '@/features/settings/unsubscribe-form.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Unsubscribe');
  return { title: t('title') };
}

/** Where the link at the end of an e-mail leads: one click turns that kind of e-mail off. */
export default async function UnsubscribePage({ searchParams }: PageProps<'/unsubscribe'>) {
  const t = await getTranslations('Unsubscribe');
  const { t: token } = await searchParams;
  return (
    <SitePage title={t('title')}>
      <UnsubscribeForm token={String(token ?? '')} />
    </SitePage>
  );
}
