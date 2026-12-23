import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '@/components/site-page.tsx';
import { TextSection } from '@/components/text-section.tsx';
import { deleteAccountLink, settingsLink } from '@/features/settings/links.ts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('PrivacyPolicy');
  return { title: t('title') };
}

const PARTS = ['kept', 'shown', 'law', 'leaving', 'cookies', 'nobodyElse'] as const;

/** "Privacidade" of the footer: what Orkult keeps, who sees it and for how long. */
export default async function PrivacyPage() {
  const t = await getTranslations('PrivacyPolicy');
  return (
    <SitePage title={t('title')}>
      {PARTS.map((part) => (
        <TextSection key={part} title={t(`${part}.title`)}>
          <p>
            {t.rich(`${part}.text`, {
              privacy: (words) => <a href={settingsLink('privacy')}>{words}</a>,
              delete: (words) => <a href={deleteAccountLink()}>{words}</a>,
            })}
          </p>
        </TextSection>
      ))}
    </SitePage>
  );
}
