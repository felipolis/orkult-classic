import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LiveRedraw } from '../../live/use-live-redraw.ts';
import { PageLayout } from '../../page/page-layout.tsx';
import { requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { unlessInvalid } from '../../server/connect.ts';
import { notifications } from '../../server/notifications.ts';
import { settingsLink } from '../../settings/links.ts';
import { GroupFilter } from '../../updates/group-filter.tsx';
import { groupChoicesOf } from '../../updates/groups.ts';
import { myUpdatesLink, updatesLink } from '../../updates/links.ts';
import { Pager } from '../../updates/pager.tsx';
import { UpdateList } from '../../updates/update-list.tsx';
import styles from './updates.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Updates');
  return { title: t('title') };
}

type UpdatesPageProps = { searchParams: Promise<{ after?: string }> };

/** "atualizações": the updates of friends of the 30 days kept, ten a page, newest first. */
export default async function UpdatesPage({ searchParams }: UpdatesPageProps) {
  const { account, profile } = await requirePerson();
  const { userId } = account;
  const t = await getTranslations('Updates');
  const { after } = await searchParams;
  const [list, groups, { settings }] = await Promise.all([
    // An id typed into the address that is none: the first page.
    unlessInvalid(notifications().listUpdates({ viewerId: userId, after }), undefined).then(
      (page) => page ?? notifications().listUpdates({ viewerId: userId }),
    ),
    groupChoicesOf(userId),
    notifications().getSettings({ userId }),
  ]);

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <LiveRedraw />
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
        <div className={styles.toolbar}>
          <a href={myUpdatesLink()}>{t('mine')}</a>
          <a href={settingsLink('privacy')}>{t('settings')}</a>
        </div>
        {settings?.hideFriendsUpdates && <p className={styles.note}>{t('hiddenOnHome')}</p>}
        <GroupFilter groups={groups} chosen={settings?.updatesGroupId} />
        {list.updates.length === 0 ? (
          <p className={styles.empty}>{t(after ? 'noMore' : 'none')}</p>
        ) : (
          <UpdateList updates={list.updates} />
        )}
        <Pager
          first={after !== undefined && updatesLink()}
          next={list.next !== undefined && updatesLink(list.next)}
        />
      </Frame>
    </PageLayout>
  );
}
