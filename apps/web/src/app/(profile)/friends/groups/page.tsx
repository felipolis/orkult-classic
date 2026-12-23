import { Frame, LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { deleteGroup } from '@/features/friends/actions.ts';
import { GroupForm } from '@/features/friends/group-form.tsx';
import { groupName } from '@/features/friends/group-name.ts';
import wrenchIcon from '@/features/people/icons/wrench.png';
import { friendsLink } from '@/features/people/links.ts';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { friends } from '@/server/friends.ts';
import styles from './groups.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Groups');
  return { title: t('pageTitle') };
}

type GroupsPageProps = { searchParams: Promise<{ group?: string }> };

/**
 * "gerenciar grupos": the wrench opens a group to rename or delete it. Groups are only seen by
 * their owner, and nobody is told they were put in one.
 */
export default async function GroupsPage({ searchParams }: GroupsPageProps) {
  const { account, profile } = await requirePerson();
  const { group: open } = await searchParams;
  const t = await getTranslations('Groups');
  const { groups } = await friends().listGroups({ ownerId: account.userId });
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={friendsLink()}>{t('friends')}</a> &gt;{' '}
      {t('pageTitle')}
    </>
  );

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('pageTitle')} heading="h1" large trail={trail}>
        <p className={styles.intro}>{t('explanation')}</p>
        <ul className={styles.groups}>
          {groups.map((group) => {
            const name = groupName(t, group);
            return (
              <li key={group.groupId}>
                <div className={styles.row}>
                  <a href={friendsLink({ group: group.groupId })}>{name}</a> ({group.members})
                  <a
                    className={styles.tool}
                    href={`/friends/groups?group=${group.groupId}`}
                    aria-label={t('manage', { name })}
                  >
                    <Image src={wrenchIcon} width={16} height={16} alt="" />
                  </a>
                </div>
                {open === group.groupId && (
                  <div className={styles.editor}>
                    <GroupForm groupId={group.groupId} name={name} />
                    <form action={deleteGroup}>
                      <input type="hidden" name="group" value={group.groupId} />
                      <LinkButton>{t('delete', { name })}</LinkButton>
                    </form>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Frame>
      <Frame title={t('new')}>
        <div className={styles.new}>
          <GroupForm />
        </div>
      </Frame>
    </PageLayout>
  );
}
