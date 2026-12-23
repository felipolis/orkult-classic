import { Role } from '@orkult/contracts/communities';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { communityView, isModerator, ROLE_NAMES } from '@/features/communities/community.ts';
import { CommunityColumn } from '@/features/communities/community-column.tsx';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { bannedLink, communityLink, membersLink } from '@/features/communities/links.ts';
import { ManageIcon } from '@/features/communities/manage-icon.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { communities } from '@/server/communities.ts';

type MembersPageProps = {
  searchParams: Promise<{ cmm?: string; page?: string; note?: string }>;
};

export async function generateMetadata({ searchParams }: MembersPageProps): Promise<Metadata> {
  const view = await communityView((await searchParams).cmm);
  const t = await getTranslations('Members');
  return { title: view ? `${view.community.name} - ${t('title')}` : t('title') };
}

/**
 * "ver membros", the newest first, with the way to manage each beside the name (Help 16608, 2008)
 * [the list's look is inferred].
 */
export default async function MembersPage({ searchParams }: MembersPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view) notFound();
  const t = await getTranslations('Members');
  const { community } = view;
  const number = pageOf(params.page);
  const { members, total } = await communities().listMembers({
    communityId: community.id,
    page: number,
  });
  const cards = await cardsOf(members.map(({ userId }) => userId));
  const cardOf = new Map(cards.map((card) => [card.userId, card]));
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={communityLink(community.id)}>{community.name}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={view.person.account} side={<CommunityColumn view={view} />}>
      <Frame
        title={
          <>
            {t('title')} <span className={styles.count}>({total})</span>
          </>
        }
        heading="h1"
        trail={trail}
      >
        <CommunityNote note={params.note} />
        {isModerator(view.standing) && (
          <p className={styles.top}>
            <a href={bannedLink(community.id)}>{t('banned')}</a>
          </p>
        )}
        <PageNav page={number} total={total} link={(to) => membersLink(community.id, to)} />
        <ul className={styles.list}>
          {members.map(({ userId, role }) => {
            const card = cardOf.get(userId);
            if (!card) return null;
            return (
              <li key={userId}>
                <a href={profileLink(userId)}>
                  <PersonPhoto card={card} size="mini" />
                </a>
                <div className={styles.about}>
                  <span>
                    <a href={profileLink(userId)}>{fullName(card)}</a>
                    <ManageIcon view={view} userId={userId} name={card.firstName} />
                  </span>
                  {role !== Role.ROLE_MEMBER && ROLE_NAMES[role] && (
                    <span className={styles.role}>{t(ROLE_NAMES[role])}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Frame>
    </PageLayout>
  );
}
