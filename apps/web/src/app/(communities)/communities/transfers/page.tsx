import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import styles from '@/app/(communities)/communities/communities.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { CommunityPhoto } from '@/features/communities/community-photo.tsx';
import { communitiesLink, communityLink } from '@/features/communities/links.ts';
import { answerOwnershipOffer } from '@/features/communities/members/actions.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf, requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { communities } from '@/server/communities.ts';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Transfers'))('title') };
}

/** "Aceitar ou recusar esta transferência": the communities their owners pass on to this person. */
export default async function TransfersPage() {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Transfers');
  const { offers } = await communities().listOwnershipOffers({ userId: account.userId });
  const givers = await cardsOf([...new Set(offers.map(({ fromId }) => fromId))]);
  const giverOf = new Map(givers.map((card) => [card.userId, card]));
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={communitiesLink()}>{t('communities')}</a> &gt;{' '}
      {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
      <Frame title={t('title')} heading="h1" trail={trail}>
        {offers.length === 0 ? (
          <p className={styles.empty}>{t('none')}</p>
        ) : (
          <ul className={styles.list}>
            {offers.map(({ community, fromId }) => {
              if (!community) return null;
              const giver = giverOf.get(fromId);
              return (
                <li key={community.id}>
                  <a className={styles.photo} href={communityLink(community.id)}>
                    <CommunityPhoto community={community} size="small" />
                  </a>
                  <div className={styles.about}>
                    <a className={styles.name} href={communityLink(community.id)}>
                      {community.name}
                    </a>
                    {giver && (
                      <span className={styles.members}>
                        {t.rich('from', {
                          name: () => <a href={profileLink(fromId)}>{fullName(giver)}</a>,
                        })}
                      </span>
                    )}
                  </div>
                  <form action={answerOwnershipOffer} className={styles.answers}>
                    <input type="hidden" name="cmm" value={community.id} />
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
