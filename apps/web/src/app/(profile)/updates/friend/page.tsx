import { Relation } from '@orkult/contracts/friends';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import styles from '@/app/(profile)/updates/updates.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { friendUpdatesLink, myUpdatesLink } from '@/features/updates/links.ts';
import { Pager } from '@/features/updates/pager.tsx';
import { UpdateList } from '@/features/updates/update-list.tsx';
import { unlessInvalid } from '@/server/connect.ts';
import { notifications } from '@/server/notifications.ts';

type FriendUpdatesPageProps = { searchParams: Promise<{ uid?: string; after?: string }> };

export async function generateMetadata({
  searchParams,
}: FriendUpdatesPageProps): Promise<Metadata> {
  const page = await pageOwner((await searchParams).uid);
  const t = await getTranslations('Updates');
  return { title: page ? t('ofFriend', { name: fullName(page.owner.card) }) : t('title') };
}

/** "atualizações" in the left column of a friend: what they did, ten a page. Friends only. */
export default async function FriendUpdatesPage({ searchParams }: FriendUpdatesPageProps) {
  const { uid, after } = await searchParams;
  const page = await pageOwner(uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  if (own) redirect(myUpdatesLink());
  const viewerId = person.account.userId;
  const friendId = owner.card.userId;
  const relation = await relationBetween(viewerId, friendId);
  if (relation.relation !== Relation.RELATION_FRIEND) notFound();
  const t = await getTranslations('Updates');
  const name = fullName(owner.card);
  const list =
    // An id typed into the address that is none: the first page.
    (await unlessInvalid(
      notifications().listFriendUpdates({ viewerId, friendId, after }),
      undefined,
    )) ?? (await notifications().listFriendUpdates({ viewerId, friendId }));

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame
        title={t('ofFriend', { name })}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={profileLink(friendId)}>{name}</a> &gt;{' '}
            {t('ofFriend', { name })}
          </>
        }
      >
        {list.updates.length === 0 ? (
          <p className={styles.empty}>
            {after ? t('noMore') : t('noneOf', { name: owner.card.firstName })}
          </p>
        ) : (
          <UpdateList updates={list.updates} />
        )}
        <Pager
          first={after !== undefined && friendUpdatesLink(friendId)}
          next={list.next !== undefined && friendUpdatesLink(friendId, list.next)}
        />
      </Frame>
    </PageLayout>
  );
}
