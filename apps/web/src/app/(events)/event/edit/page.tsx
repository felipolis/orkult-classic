import { Privacy } from '@orkult/contracts/events';
import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getNow, getTranslations } from 'next-intl/server';
import styles from '@/app/(events)/event/event.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { cancelEvent } from '@/features/events/actions.ts';
import { todayIn } from '@/features/events/days.ts';
import { EventForm, type PrivacyName } from '@/features/events/event-form.tsx';
import { eventLink, eventsLink } from '@/features/events/links.ts';
import { closeFriendsOf } from '@/features/friends/close-friends.ts';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { unlessInvalid } from '@/server/connect.ts';
import { events } from '@/server/events.ts';

type EditEventPageProps = { searchParams: Promise<{ id?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Event'))('editTitle') };
}

const PRIVACY_NAMES: Record<number, PrivacyName> = {
  [Privacy.PRIVACY_OPEN]: 'open',
  [Privacy.PRIVACY_PUBLIC]: 'public',
  [Privacy.PRIVACY_PRIVATE]: 'private',
};

/**
 * "editar" an event: the same form it was made with, the guests already invited kept, and
 * "cancelar evento" at the end. Only its owner, and only while it has not happened.
 */
export default async function EditEventPage({ searchParams }: EditEventPageProps) {
  const person = await requirePerson();
  const viewerId = person.account.userId;
  const { event } = await unlessInvalid(
    events().getEvent({ viewerId, eventId: (await searchParams).id ?? '', opened: false }),
    { event: undefined },
  );
  if (!event || event.ownerId !== viewerId || event.cancelled || event.past) notFound();
  const t = await getTranslations('Event');
  const [friends, now] = await Promise.all([closeFriendsOf(viewerId), getNow()]);

  return (
    <PageLayout signedInAs={person.account} side={<PersonColumn owner={person.profile} />}>
      <Frame
        title={t('editTitle')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={eventsLink()}>{t('events')}</a> &gt;{' '}
            <a href={eventLink(event.id)}>{event.title}</a> &gt; {t('editTitle')}
          </>
        }
      >
        <EventForm
          event={{
            id: event.id,
            title: event.title,
            privacy: PRIVACY_NAMES[event.privacy] ?? 'open',
            date: event.date,
            time: event.time,
            timeZone: event.timeZone,
            address: event.address,
            details: event.details,
          }}
          friends={friends}
          invitedIds={event.guests.map(({ userId }) => userId)}
          today={todayIn(event.timeZone, now)}
          cancel={eventLink(event.id)}
        />
      </Frame>
      <Frame title={t('cancelTitle')}>
        <form className={styles.cancel} action={cancelEvent}>
          <input type="hidden" name="id" value={event.id} />
          <p>{t('cancelNote')}</p>
          <label className={styles.sure}>
            <input type="checkbox" name="sure" required /> {t('cancelSure')}
          </label>
          <SmallButton>{t('cancelEvent')}</SmallButton>
        </form>
      </Frame>
    </PageLayout>
  );
}
