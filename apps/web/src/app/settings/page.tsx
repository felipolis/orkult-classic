import { Frame, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../page/page-layout.tsx';
import { requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { ChatSettings } from '../../settings/chat-settings.tsx';
import { GeneralSettings } from '../../settings/general-settings.tsx';
import { type SettingsTab, settingsLink } from '../../settings/links.ts';
import { NotificationSettings } from '../../settings/notification-settings.tsx';
import { PrivacySettings } from '../../settings/privacy-settings.tsx';
import styles from '../../settings/settings.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Settings');
  return { title: t('title') };
}

const TABS: SettingsTab[] = ['general', 'privacy', 'notifications', 'chat'];

type SettingsPageProps = { searchParams: Promise<{ tab?: string; saved?: string }> };

/**
 * "configurações", as the page of 2008: geral, privacidade, notificações and the chat of
 * November 2008. The mobile tab is left out.
 */
export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Settings');
  const { tab: asked, saved } = await searchParams;
  const tab = TABS.find((each) => each === asked) ?? 'general';
  const userId = account.userId;

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; {t('title')}
          </>
        }
      >
        <Tabs
          label={t('tabs')}
          current={tab}
          tabs={TABS.map((each) => ({
            key: each,
            label: t(`tab.${each}`),
            href: settingsLink(each),
          }))}
        />
        {saved !== undefined && (
          <p role="status" className={styles.saved}>
            {t('saved')}
          </p>
        )}
        {
          {
            general: <GeneralSettings safetyFilter={account.safetyFilter} />,
            privacy: <PrivacySettings userId={userId} feedsAudience={profile.ownFeedsAudience} />,
            notifications: <NotificationSettings userId={userId} />,
            chat: <ChatSettings userId={userId} />,
          }[tab]
        }
      </Frame>
    </PageLayout>
  );
}
