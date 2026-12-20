import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { notifications } from '../server/notifications.ts';
import { GroupFilter } from './group-filter.tsx';
import { groupChoicesOf } from './groups.ts';
import { myUpdatesLink, updatesLink } from './links.ts';
import { UpdateList } from './update-list.tsx';
import styles from './updates-box.module.css';

/** The home shows the last day, as the Help of 2008 says. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * "atualizações dos meus amigos (nas últimas 24 horas)" on the home: up to ten, the group
 * chosen over it, and the way to all of them and to one's own. Nothing when one chose not to see.
 */
export async function UpdatesBox({ userId }: { userId: string }) {
  const t = await getTranslations('Updates');
  const { settings } = await notifications().getSettings({ userId });
  if (settings?.hideFriendsUpdates) return null;
  const [{ updates, next }, groups] = await Promise.all([
    notifications().listUpdates({ viewerId: userId, since: Date.now() - DAY_MS }),
    groupChoicesOf(userId),
  ]);

  return (
    <Frame
      title={
        <>
          {t('title')} <span className={styles.when}>{t('lastDay')}</span>
        </>
      }
      footer={
        <>
          <a href={updatesLink()}>{next ? t('seeMore') : t('seeAll')}</a>
          <a href={myUpdatesLink()}>{t('mine')}</a>
        </>
      }
    >
      <GroupFilter groups={groups} chosen={settings?.updatesGroupId} />
      {updates.length === 0 ? (
        <p className={styles.empty}>{t('noneToday')}</p>
      ) : (
        <UpdateList updates={updates} />
      )}
    </Frame>
  );
}
