import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { answerJoinRequest } from '../../../communities/actions.ts';
import { communityView, isModerator } from '../../../communities/community.ts';
import { CommunityColumn } from '../../../communities/community-column.tsx';
import { CommunityNote } from '../../../communities/community-note.tsx';
import { communityLink, requestsLink } from '../../../communities/links.ts';
import { PageNav, pageOf } from '../../../communities/page-nav.tsx';
import { PageLayout } from '../../../page/page-layout.tsx';
import { fullName, profileLink } from '../../../people/names.ts';
import { cardsOf } from '../../../people/person.ts';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { communities } from '../../../server/communities.ts';
import styles from '../community-lists.module.css';

type RequestsPageProps = {
  searchParams: Promise<{ cmm?: string; page?: string; note?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('JoinRequests'))('title') };
}

/**
 * Who asked to join a moderated community, the oldest first: its owner and moderators let them in
 * or not ("Pending memberships", Help of 2009; the page of 2008 is inferred).
 */
export default async function RequestsPage({ searchParams }: RequestsPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view || !isModerator(view.standing)) notFound();
  const t = await getTranslations('JoinRequests');
  const format = await getFormatter();
  const { community, person } = view;
  const number = pageOf(params.page);
  const { requests, total } = await communities().listJoinRequests({
    communityId: community.id,
    viewerId: person.account.userId,
    page: number,
  });
  const cards = await cardsOf(requests.map(({ userId }) => userId));
  const cardOf = new Map(cards.map((card) => [card.userId, card]));
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={communityLink(community.id)}>{community.name}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={person.account.email} side={<CommunityColumn view={view} />}>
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
        <PageNav page={number} total={total} link={(to) => requestsLink(community.id, to)} />
        {requests.length === 0 ? (
          <p className={styles.empty}>{t('none')}</p>
        ) : (
          <ul className={styles.list}>
            {requests.map(({ userId, askedAt }) => {
              const card = cardOf.get(userId);
              if (!card) return null;
              return (
                <li key={userId}>
                  <a href={profileLink(userId)}>
                    <PersonPhoto card={card} size="mini" />
                  </a>
                  <div className={styles.about}>
                    <a href={profileLink(userId)}>{fullName(card)}</a>
                    <span className={styles.role}>
                      {t('askedAt', { when: format.dateTime(askedAt, { dateStyle: 'short' }) })}
                    </span>
                  </div>
                  <form action={answerJoinRequest} className={styles.answers}>
                    <input type="hidden" name="cmm" value={community.id} />
                    <input type="hidden" name="uid" value={userId} />
                    <SmallButton name="answer" value="accept">
                      {t('accept')}
                    </SmallButton>
                    <SmallButton name="answer" value="refuse">
                      {t('refuse')}
                    </SmallButton>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}
