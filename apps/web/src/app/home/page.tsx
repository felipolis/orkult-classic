import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '../../page/page-layout.tsx';
import { FriendsBox } from '../../people/friends-box.tsx';
import { friendsBoxOf, requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { RequestsBox } from '../../people/requests-box.tsx';
import { friends } from '../../server/friends.ts';
import styles from './home.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Home');
  return { title: t('pageTitle') };
}

type HomePageProps = { searchParams: Promise<{ full?: string }> };

export default async function HomePage({ searchParams }: HomePageProps) {
  const { account, profile } = await requirePerson();
  const { userId } = account;
  const t = await getTranslations('Home');
  const [box, { requests }, { groups }, { full }] = await Promise.all([
    friendsBoxOf(userId),
    friends().listRequests({ userId }),
    friends().listGroups({ ownerId: userId }),
    searchParams,
  ]);

  return (
    <PageLayout
      signedInAs={account.email}
      side={<PersonColumn owner={profile} />}
      end={<FriendsBox ownerId={userId} own cards={box.cards} total={box.total} />}
    >
      <Frame title={t('welcome', { name: profile.card.firstName })} heading="h1" large>
        <div className={styles.welcome}>
          {full !== undefined && (
            <p role="alert" className={styles.alert}>
              {t('full')}
            </p>
          )}
          <p>{t(box.total === 0 ? 'noFriendsYet' : 'friendsSoFar', { count: box.total })}</p>
        </div>
      </Frame>
      {requests.length > 0 && <RequestsBox requests={requests} groups={groups} />}
    </PageLayout>
  );
}
