import { SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { communityView, isModerator } from '@/features/communities/community.ts';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { bannedLink, membersLink } from '@/features/communities/links.ts';
import { manageMember } from '@/features/communities/members/actions.ts';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { communities } from '@/server/communities.ts';

type BannedPageProps = {
  searchParams: Promise<{ cmm?: string; page?: string; note?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Banned'))('title') };
}

/** Who was banned, for the owner and moderators to let back (Help 35609, 2008) [the page is inferred]. */
export default async function BannedPage({ searchParams }: BannedPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view || !isModerator(view.standing)) notFound();
  const t = await getTranslations('Banned');
  const { community, person } = view;
  const number = pageOf(params.page);
  const { userIds, total } = await communities().listBanned({
    communityId: community.id,
    viewerId: person.account.userId,
    page: number,
  });
  const cards = await cardsOf(userIds);

  return (
    <SectionPage
      view={view}
      title={t('title')}
      steps={
        <>
          <a href={membersLink(community.id)}>{t('members')}</a> &gt; {t('title')}
        </>
      }
    >
      <CommunityNote note={params.note} />
      <PageNav page={number} total={total} link={(to) => bannedLink(community.id, to)} />
      {cards.length === 0 ? (
        <p className={styles.empty}>{t('none')}</p>
      ) : (
        <ul className={styles.list}>
          {cards.map((card) => (
            <li key={card.userId}>
              <a href={profileLink(card.userId)}>
                <PersonPhoto card={card} size="mini" />
              </a>
              <a href={profileLink(card.userId)}>{fullName(card)}</a>
              <form action={manageMember}>
                <input type="hidden" name="cmm" value={community.id} />
                <input type="hidden" name="uid" value={card.userId} />
                <input type="hidden" name="back" value="banned" />
                <SmallButton name="act" value="unban">
                  {t('unban')}
                </SmallButton>
              </form>
            </li>
          ))}
        </ul>
      )}
    </SectionPage>
  );
}
