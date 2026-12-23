import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { communityView, isMember } from '@/features/communities/community.ts';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { InviteForm } from '@/features/communities/members/invite-form.tsx';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { closeFriendsOf } from '@/features/friends/close-friends.ts';
import { communities } from '@/server/communities.ts';

type InvitePageProps = { searchParams: Promise<{ cmm?: string; note?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('InviteFriends'))('title') };
}

/** "convidar amigos" to a community, for its members. */
export default async function InvitePage({ searchParams }: InvitePageProps) {
  const { cmm, note } = await searchParams;
  const view = await communityView(cmm);
  if (!view || !isMember(view.standing)) notFound();
  const t = await getTranslations('InviteFriends');
  const inviterId = view.person.account.userId;
  const all = await closeFriendsOf(inviterId);
  const { userIds } = await communities().listOutside({
    communityId: view.community.id,
    inviterId,
    friendIds: all.map(({ id }) => id),
  });
  const outside = new Set(userIds);
  const friends = all.filter(({ id }) => outside.has(id));

  return (
    <SectionPage view={view} title={t('title')}>
      <CommunityNote note={note} />
      {friends.length === 0 ? (
        <p className={styles.empty}>{t(all.length ? 'allInside' : 'noFriends')}</p>
      ) : (
        <>
          <p className={styles.top}>{t('explain')}</p>
          <InviteForm communityId={view.community.id} friends={friends} />
        </>
      )}
    </SectionPage>
  );
}
