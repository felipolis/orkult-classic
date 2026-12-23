import type { Group } from '@orkult/contracts/friends';
import { Frame, SmallButtonLink } from '@orkult/ui';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import wrenchIcon from '@/features/people/icons/wrench.png';
import { friendsLink } from '@/features/people/links.ts';
import { groupName } from './group-name.ts';
import styles from './groups-box.module.css';

type GroupsBoxProps = { groups: Group[]; current: string | undefined };

/** "grupos de amigos", on the right of one's own list: each group shows only its friends. */
export async function GroupsBox({ groups, current }: GroupsBoxProps) {
  const t = await getTranslations('Groups');
  return (
    <Frame
      title={t('title')}
      footer={<SmallButtonLink href="/friends/groups">{t('new')}</SmallButtonLink>}
    >
      <ul className={styles.groups}>
        <li className={current ? undefined : styles.current}>
          <a href={friendsLink()}>{t('all')}</a>
        </li>
        {groups.map((group) => (
          <li
            key={group.groupId}
            className={group.groupId === current ? styles.current : undefined}
          >
            <a href={friendsLink({ group: group.groupId })}>{groupName(t, group)}</a> (
            {group.members})
            <a
              className={styles.tool}
              href={`/friends/groups?group=${group.groupId}`}
              aria-label={t('manage', { name: groupName(t, group) })}
            >
              <Image src={wrenchIcon} width={16} height={16} alt="" />
            </a>
          </li>
        ))}
      </ul>
    </Frame>
  );
}
