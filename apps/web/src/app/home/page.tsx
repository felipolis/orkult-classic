import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { VerifyContact } from '../../account/verify-contact.tsx';
import { CommunitiesBox } from '../../communities/communities-box.tsx';
import { CommunityNotices } from '../../communities/community-notices.tsx';
import { EventsBox } from '../../events/events-box.tsx';
import { LiveRedraw } from '../../live/use-live-redraw.ts';
import { unreadMessages } from '../../messages/unread.ts';
import { PageLayout } from '../../page/page-layout.tsx';
import { BirthdaysBox } from '../../people/birthdays-box.tsx';
import { FriendsBox } from '../../people/friends-box.tsx';
import { friendsBoxOf, requirePerson } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { RequestsBox } from '../../people/requests-box.tsx';
import { Visitors } from '../../people/visitors.tsx';
import { PhotoCommentsBox } from '../../photos/photo-comments-box.tsx';
import { mediaSummaryOf } from '../../photos/summary.ts';
import { Counters } from '../../profile/counters.tsx';
import { QuestionNews } from '../../questions/question-news.tsx';
import { countScraps } from '../../scraps/count.ts';
import { friends } from '../../server/friends.ts';
import { WaitingTestimonials } from '../../testimonials/waiting-testimonials.tsx';
import { UpdatesBox } from '../../updates/updates-box.tsx';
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
  const [box, { requests }, { groups }, { full }, scrapCount, mediaSummary, unread] =
    await Promise.all([
      friendsBoxOf(userId),
      friends().listRequests({ userId }),
      friends().listGroups({ ownerId: userId }),
      searchParams,
      countScraps(userId, userId),
      mediaSummaryOf(userId, userId),
      unreadMessages(userId),
    ]);

  return (
    <PageLayout
      signedInAs={account}
      tab="home"
      side={<PersonColumn owner={profile} />}
      end={
        <>
          <FriendsBox ownerId={userId} own cards={box.cards} total={box.total} />
          <CommunitiesBox ownerId={userId} own />
        </>
      }
    >
      <LiveRedraw />
      <Frame title={t('welcome', { name: profile.card.firstName })} heading="h1" large roundCorner>
        <div className={styles.welcome}>
          {full !== undefined && (
            <p role="alert" className={styles.alert}>
              {t('full')}
            </p>
          )}
          {account.pendingContactEmail && <VerifyContact email={account.pendingContactEmail} />}
          <Counters
            ownerId={userId}
            scraps={scrapCount}
            media={mediaSummary}
            fans={profile.fans}
            unreadMessages={unread}
          />
          <Visitors ownerId={userId} />
          <WaitingTestimonials ownerId={userId} />
          <QuestionNews userId={userId} />
          <CommunityNotices userId={userId} />
          <p>{t(box.total === 0 ? 'noFriendsYet' : 'friendsSoFar', { count: box.total })}</p>
        </div>
      </Frame>
      {requests.length > 0 && <RequestsBox requests={requests} groups={groups} />}
      <EventsBox userId={userId} />
      <PhotoCommentsBox userId={userId} />
      {profile.page?.ownBirthdayReminders !== false && <BirthdaysBox userId={userId} />}
      <UpdatesBox userId={userId} />
    </PageLayout>
  );
}
