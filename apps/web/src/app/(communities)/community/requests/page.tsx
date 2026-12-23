import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { communityView, isModerator } from '@/features/communities/community.ts';
import { CommunityColumn } from '@/features/communities/community-column.tsx';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { communityLink } from '@/features/communities/links.ts';
import { answerJoinRequests } from '@/features/communities/members/actions.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { communities } from '@/server/communities.ts';

type RequestsPageProps = {
  searchParams: Promise<{ cmm?: string; note?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('JoinRequests'))('title') };
}

/**
 * Who asked to join a moderated community, the fifteen who wait the longest: yes or no beside each
 * name, or "aceitar todos" and "recusar todos" for the fifteen (Help 16601, 2008).
 */
export default async function RequestsPage({ searchParams }: RequestsPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view || !isModerator(view.standing)) notFound();
  const t = await getTranslations('JoinRequests');
  const format = await getFormatter();
  const { community, person } = view;
  const { requests, total } = await communities().listJoinRequests({
    communityId: community.id,
    viewerId: person.account.userId,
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
    <PageLayout signedInAs={person.account} side={<CommunityColumn view={view} />}>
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
        {requests.length === 0 ? (
          <p className={styles.empty}>{t('none')}</p>
        ) : (
          <>
            <form action={answerJoinRequests} className={styles.all}>
              <input type="hidden" name="cmm" value={community.id} />
              {requests.map(({ userId }) => (
                <input key={userId} type="hidden" name="uid" value={userId} />
              ))}
              <SmallButton name="answer" value="accept">
                {t('acceptAll')}
              </SmallButton>
              <SmallButton name="answer" value="refuse">
                {t('refuseAll')}
              </SmallButton>
            </form>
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
                    <form action={answerJoinRequests} className={styles.answers}>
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
          </>
        )}
      </Frame>
    </PageLayout>
  );
}
