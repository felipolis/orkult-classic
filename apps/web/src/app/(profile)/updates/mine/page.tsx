import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import styles from '@/app/(profile)/updates/updates.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { settingsLink } from '@/features/settings/links.ts';
import { myUpdatesLink, updatesLink } from '@/features/updates/links.ts';
import { Pager } from '@/features/updates/pager.tsx';
import { UpdateList } from '@/features/updates/update-list.tsx';
import { unlessInvalid } from '@/server/connect.ts';
import { notifications } from '@/server/notifications.ts';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Updates');
  return { title: t('mine') };
}

type MyUpdatesPageProps = { searchParams: Promise<{ after?: string }> };

/**
 * "minhas atualizações": what friends got of one's own, each with "ocultar" to take it out of
 * every friend's updates. "ocultar atualizações", in "configurações", stops the new ones.
 */
export default async function MyUpdatesPage({ searchParams }: MyUpdatesPageProps) {
  const { account, profile } = await requirePerson();
  const { userId } = account;
  const t = await getTranslations('Updates');
  const { after } = await searchParams;
  const [list, { settings }] = await Promise.all([
    unlessInvalid(notifications().listMyUpdates({ ownerId: userId, after }), undefined).then(
      (page) => page ?? notifications().listMyUpdates({ ownerId: userId }),
    ),
    notifications().getSettings({ userId }),
  ]);

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame
        title={t('mine')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={updatesLink()}>{t('title')}</a> &gt;{' '}
            {t('mine')}
          </>
        }
      >
        <p className={settings?.hideMyUpdates ? styles.note : styles.explanation}>
          {settings?.hideMyUpdates ? t('youHide') : t('mineExplanation')}{' '}
          <a href={settingsLink('privacy')}>{t('settings')}</a>
        </p>
        {list.updates.length === 0 ? (
          <p className={styles.empty}>{t(after ? 'noMore' : 'noneMine')}</p>
        ) : (
          <UpdateList updates={list.updates} hiding />
        )}
        <Pager
          first={after !== undefined && myUpdatesLink()}
          next={list.next !== undefined && myUpdatesLink(list.next)}
        />
      </Frame>
    </PageLayout>
  );
}
