import { FormRows, Frame, SmallButton, Tabs } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../page/page-layout.tsx';
import { requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { notifications } from '../../server/notifications.ts';
import { saveEmailSettings, saveUpdateSettings } from '../../settings/actions.ts';
import { emailLabelOf } from '../../settings/email-labels.ts';
import { myUpdatesLink, type SettingsTab, settingsLink } from '../../updates/links.ts';
import styles from './settings.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Settings');
  return { title: t('title') };
}

const TABS: SettingsTab[] = ['privacy', 'notifications'];

type SettingsPageProps = { searchParams: Promise<{ tab?: string; saved?: string }> };

/**
 * "configurações", as the page of October 2007, with only the tabs this stage uses: privacy, for
 * the updates, and notifications, for the e-mails. The rest comes with its own stage.
 */
export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Settings');
  const { tab: asked, saved } = await searchParams;
  const tab = TABS.find((each) => each === asked) ?? 'privacy';
  const { settings } = await notifications().getSettings({ userId: account.userId });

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
        {tab === 'privacy' ? (
          <form action={saveUpdateSettings} className={styles.form}>
            <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>
              <fieldset className={styles.group}>
                <legend>{t('myUpdates')}</legend>
                <p>{t('whatFriendsSee')}</p>
                <label>
                  <input
                    type="radio"
                    name="mine"
                    value="show"
                    defaultChecked={!settings?.hideMyUpdates}
                  />
                  {t('showMine')}
                </label>
                <label>
                  <input
                    type="radio"
                    name="mine"
                    value="hide"
                    defaultChecked={settings?.hideMyUpdates}
                  />
                  {t('hideMine')}
                </label>
                <p className={styles.hint}>
                  {t('hideMineHint')} <a href={myUpdatesLink()}>{t('seeMine')}</a>
                </p>
              </fieldset>
              <fieldset className={styles.group}>
                <legend>{t('friendsUpdates')}</legend>
                <label>
                  <input
                    type="checkbox"
                    name="friends"
                    value="hide"
                    defaultChecked={settings?.hideFriendsUpdates}
                  />
                  {t('hideFriends')}
                </label>
              </fieldset>
            </FormRows>
          </form>
        ) : (
          <form action={saveEmailSettings} className={styles.form}>
            <FormRows buttons={<SmallButton>{t('save')}</SmallButton>}>
              <fieldset className={styles.group}>
                <legend>{t('emailWhen')}</legend>
                {(settings?.emails ?? []).flatMap(({ kind, wanted }) => {
                  const label = emailLabelOf(kind);
                  if (!label) return [];
                  return [
                    <label key={kind}>
                      <input type="checkbox" name="email" value={kind} defaultChecked={wanted} />
                      {t(`email.${label}`)}
                    </label>,
                  ];
                })}
                <p className={styles.hint}>{t('emailHint')}</p>
              </fieldset>
            </FormRows>
          </form>
        )}
      </Frame>
    </PageLayout>
  );
}
