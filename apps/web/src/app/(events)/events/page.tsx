import { Relation } from '@orkult/contracts/friends';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getNow, getTimeZone, getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { realDay, todayIn, weekOf } from '@/features/events/days.ts';
import { EventForm } from '@/features/events/event-form.tsx';
import { eventsLink } from '@/features/events/links.ts';
import { WeekCalendar } from '@/features/events/week-calendar.tsx';
import { closeFriendsOf } from '@/features/friends/close-friends.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { LiveRedraw } from '@/lib/use-live-redraw.ts';
import { events } from '@/server/events.ts';

type EventsPageProps = { searchParams: Promise<{ uid?: string; from?: string }> };

export async function generateMetadata({ searchParams }: EventsPageProps): Promise<Metadata> {
  const t = await getTranslations('Events');
  const page = await pageOwner((await searchParams).uid);
  if (!page) return { title: (await getTranslations('NotFound'))('title') };
  return { title: page.own ? t('mine') : t('theirs', { name: fullName(page.owner.card) }) };
}

/**
 * "Navneet's events" (oct/2008): on top, the form to invite the owner of the page to an event,
 * or to make one of one's own; under it, a week of the events they own, are going to or might
 * go to, as the person signed in may see them.
 */
export default async function EventsPage({ searchParams }: EventsPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Events');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const [timeZone, now, relation] = await Promise.all([
    getTimeZone(),
    getNow(),
    own ? undefined : relationBetween(viewerId, ownerId),
  ]);
  const today = todayIn(timeZone, now);
  const thisWeek = weekOf(today);
  const from = weekOf(realDay(params.from) ?? today);
  const invites = own || relation?.relation === Relation.RELATION_FRIEND;
  const [week, friends] = await Promise.all([
    events().listWeek({ viewerId, personId: ownerId, from }),
    invites ? closeFriendsOf(viewerId) : [],
  ]);
  // A friend who ignores one, or whom one ignores, is not offered.
  const offered = own || friends.some(({ id }) => id === ownerId);
  const title = own ? t('mine') : t('theirs', { name: owner.card.firstName });
  const uid = own ? undefined : ownerId;

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <LiveRedraw />
      {offered && (
        <Frame title={own ? t('create') : t('invite', { name: owner.card.firstName })}>
          <EventForm
            friends={friends}
            chosenIds={uid ? [uid] : []}
            today={today}
            cancel={eventsLink(uid)}
          />
        </Frame>
      )}
      <Frame
        title={title}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt;{' '}
            {!own && (
              <>
                <a href={profileLink(ownerId)}>{fullName(owner.card)}</a> &gt;{' '}
              </>
            )}
            {title}
          </>
        }
      >
        <WeekCalendar uid={uid} from={from} thisWeek={thisWeek} events={week.events} />
      </Frame>
    </PageLayout>
  );
}
