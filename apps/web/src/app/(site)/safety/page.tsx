import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SitePage } from '@/components/site-page.tsx';
import { TextNotice, TextSection } from '@/components/text-section.tsx';
import { SAFERNET_LINK } from '@/features/moderation/links.ts';
import { settingsLink } from '@/features/settings/links.ts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Safety');
  return { title: t('title') };
}

const ITEMS = {
  privacy: ['privacy.privacyTab', 'privacy.ignore', 'privacy.seenAs', 'privacy.filter'],
  reporting: ['reporting.where', 'reporting.spam', 'reporting.impersonation', 'reporting.answer'],
  tips: ['tips.password', 'tips.publicComputer', 'tips.hoaxes', 'tips.strangers', 'tips.address'],
} as const;

/**
 * "Centro de segurança", in the parts of the page of October 2008: the notice of the TAC, the
 * policies, the privacy and safety tools, the tips, the advice for parents, the work with the
 * authorities and where to report a crime outside Orkult. The words are ours.
 */
export default async function SafetyPage() {
  const t = await getTranslations('Safety');
  const safernet = (words: React.ReactNode) => (
    <a href={SAFERNET_LINK} rel="noopener" target="_blank">
      {words}
    </a>
  );
  const list = (part: keyof typeof ITEMS) => (
    <ul>
      {ITEMS[part].map((item) => (
        <li key={item}>
          {t.rich(item, {
            privacy: (words) => <a href={settingsLink('privacy')}>{words}</a>,
            general: (words) => <a href={settingsLink('general')}>{words}</a>,
          })}
        </li>
      ))}
    </ul>
  );

  return (
    <SitePage title={t('title')}>
      <TextNotice>
        <p>
          <b>{t('clean')}</b> {t.rich('crime', { link: safernet })}
        </p>
      </TextNotice>
      <TextSection title={t('policies.title')}>
        <p>
          {t.rich('policies.text', {
            terms: (words) => <a href="/terms">{words}</a>,
            privacy: (words) => <a href="/privacy">{words}</a>,
          })}
        </p>
      </TextSection>
      <TextSection title={t('privacy.title')}>{list('privacy')}</TextSection>
      <TextSection title={t('reporting.title')}>{list('reporting')}</TextSection>
      <TextSection title={t('tips.title')}>{list('tips')}</TextSection>
      <TextSection title={t('parents.title')}>
        <p>{t('parents.text')}</p>
      </TextSection>
      <TextSection title={t('authorities.title')}>
        <p>{t('authorities.text')}</p>
      </TextSection>
      <TextSection title={t('outside.title')}>
        <p>{t.rich('outside.text', { link: safernet })}</p>
      </TextSection>
    </SitePage>
  );
}
