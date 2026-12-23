import { FANS_PER_PAGE } from '@orkult/contracts/people-rules';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import styles from '@/app/(profile)/friends/friends.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { cardsOf, relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { fansLink } from '@/features/profile/links.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { profiles } from '@/server/profiles.ts';

type FansPageProps = { searchParams: Promise<{ uid?: string; page?: string }> };

export async function generateMetadata({ searchParams }: FansPageProps): Promise<Metadata> {
  const t = await getTranslations('Fans');
  const page = await pageOwner((await searchParams).uid);
  return {
    title: page?.own === false ? t('theirs', { name: page.owner.card.firstName }) : t('mine'),
  };
}

/** Where the star of the home page leads: who the fans are, the newest first (Help, 2008). */
export default async function FansPage({ searchParams }: FansPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Fans');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const number = pageOf(params.page);
  const [{ fanIds, total }, relation] = await Promise.all([
    unlessInvalid(profiles().listFans({ idolId: ownerId, viewerId, page: number }), {
      fanIds: [],
      total: 0,
    }),
    own ? undefined : relationBetween(viewerId, ownerId),
  ]);
  const cards = await cardsOf(fanIds);
  const uid = own ? undefined : ownerId;

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame
        title={
          <>
            {own ? t('mine') : t('theirs', { name: owner.card.firstName })}{' '}
            <span className={styles.count}>({total})</span>
          </>
        }
        heading="h1"
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt;{' '}
            {own ? t('mine') : <a href={profileLink(ownerId)}>{fullName(owner.card)}</a>}
          </>
        }
      >
        <PageNav
          page={number}
          total={total}
          perPage={FANS_PER_PAGE}
          link={(to) => fansLink(uid, to)}
        />
        {cards.length === 0 ? (
          <p className={styles.empty}>
            {owner.reduced ? t('hidden', { name: owner.card.firstName }) : t('none')}
          </p>
        ) : (
          <ul className={styles.list}>
            {cards.map((card) => (
              <li key={card.userId} className={styles.friend}>
                <a href={profileLink(card.userId)}>
                  <PersonPhoto card={card} size="small" />
                </a>
                <div className={styles.name}>
                  <a href={profileLink(card.userId)}>{fullName(card)}</a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}
