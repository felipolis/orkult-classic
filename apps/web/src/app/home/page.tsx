import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { VerifyContact } from '@/features/account/verify-contact.tsx';
import { CommunitiesBox } from '@/features/communities/communities-box.tsx';
import { CommunityNotices } from '@/features/communities/community-notices.tsx';
import { EventsBox } from '@/features/events/events-box.tsx';
import { BirthdaysBox } from '@/features/friends/birthdays-box.tsx';
import { FriendsBox } from '@/features/friends/friends-box.tsx';
import { RequestsBox } from '@/features/friends/requests-box.tsx';
import { unreadMessages } from '@/features/messages/unread.ts';
import { friendsBoxOf, requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { Visitors } from '@/features/people/visitors.tsx';
import { PhotoCommentsBox } from '@/features/photos/photo-comments-box.tsx';
import { mediaSummaryOf } from '@/features/photos/summary.ts';
import { Counters } from '@/features/profile/counters.tsx';
import { QuestionNews } from '@/features/questions/question-news.tsx';
import { countScraps } from '@/features/scraps/count.ts';
import { WaitingTestimonials } from '@/features/testimonials/waiting-testimonials.tsx';
import { UpdatesBox } from '@/features/updates/updates-box.tsx';
import { LiveRedraw } from '@/lib/use-live-redraw.ts';
import { friends } from '@/server/friends.ts';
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
