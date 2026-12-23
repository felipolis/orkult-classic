import { Privacy } from '@orkult/contracts/events';
import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getFormatter, getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { PageLayout } from '@/components/page-layout.tsx';
import membersIcon from '@/features/communities/icons/members.png';
import { answerEvent, joinEvent } from '@/features/events/actions.ts';
import { clockOf, msOf } from '@/features/events/days.ts';
import { EventMap } from '@/features/events/event-map.tsx';
import { EventPhotos } from '@/features/events/event-photos.tsx';
import { answerName } from '@/features/events/guests.ts';
import { GuestsBox } from '@/features/events/guests-box.tsx';
import { editEventLink, eventsLink } from '@/features/events/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf, requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { LiveRedraw } from '@/lib/use-live-redraw.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { events } from '@/server/events.ts';
import { readSettings } from '@/server/settings.ts';
import styles from './event.module.css';

type EventPageProps = { searchParams: Promise<{ id?: string; upload?: string }> };

async function eventOf(id: string | undefined) {
  const person = await requirePerson();
  const answer = await unlessInvalid(
    events().getEvent({ viewerId: person.account.userId, eventId: id ?? '', opened: true }),
    { event: undefined, answer: undefined, mayAnswer: false, mayJoin: false, mayAddPhotos: false },
  );
  return { person, ...answer };
}

export async function generateMetadata({ searchParams }: EventPageProps): Promise<Metadata> {
  const { event } = await eventOf((await searchParams).id);
  return { title: event ? event.title : (await getTranslations('NotFound'))('title') };
}

const PRIVACY_NAMES = {
  [Privacy.PRIVACY_OPEN]: 'open',
  [Privacy.PRIVACY_PUBLIC]: 'public',
  [Privacy.PRIVACY_PRIVATE]: 'private',
} as Record<Privacy, 'open' | 'public' | 'private'>;

/**
 * An event (nov/2008): the people icon, its title and "Início > Eventos > …", then proprietário,
 * privacidade, data, hora, onde with its map and detalhes; "editar" for its owner. At the right,
 * the guests by answer; under it, the photos of the event. A private event, to anyone not
 * invited, does not exist.
 */
export default async function EventPage({ searchParams }: EventPageProps) {
  const params = await searchParams;
  const { person, event, answer, mayAnswer, mayJoin, mayAddPhotos } = await eventOf(params.id);
  if (!event) notFound();
  const t = await getTranslations('Event');
  const format = await getFormatter();
  const viewerId = person.account.userId;
  const [owner] = await cardsOf([event.ownerId]);
  const own = viewerId === event.ownerId;
  const on = !event.cancelled && !event.past;
  const time =
    event.time && format.dateTime(clockOf(event.time), { timeZone: 'UTC', timeStyle: 'short' });
  const given = answer === undefined ? undefined : answerName(answer);

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={person.profile} />}
      end={<GuestsBox eventId={event.id} guests={event.guests} viewerId={viewerId} />}
    >
      <LiveRedraw />
      <Frame
        title={
          <span className={styles.head}>
            <Image src={membersIcon} width={32} height={32} alt="" />
            {event.title}
          </span>
        }
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={eventsLink()}>{t('events')}</a> &gt;{' '}
            {event.title}
          </>
        }
      >
        {event.cancelled && <p className={styles.notice}>{t('cancelledNotice')}</p>}
        {!event.cancelled && event.past && <p className={styles.notice}>{t('pastNotice')}</p>}
        {own && on && (
          <p className={styles.edit}>
            <a href={editEventLink(event.id)}>{t('edit')}</a>
          </p>
        )}
        <dl className={styles.facts}>
          <dt>{t('owner')}:</dt>
          <dd>{owner ? <a href={profileLink(owner.userId)}>{fullName(owner)}</a> : '—'}</dd>
          <dt>{t('privacy')}:</dt>
          <dd>{t(`privacies.${PRIVACY_NAMES[event.privacy] ?? 'private'}`)}</dd>
          <dt>{t('date')}:</dt>
          <dd>
            {format.dateTime(msOf(event.date), {
              timeZone: 'UTC',
              day: '2-digit',
              month: '2-digit',
              year: '2-digit',
            })}
          </dd>
          {time && (
            <>
              <dt>{t('time')}:</dt>
              <dd>{time}</dd>
            </>
          )}
          {event.address && (
            <>
              <dt>{t('where')}:</dt>
              <dd>
                {event.address}
                {event.place && (
                  <EventMap
                    latitude={event.place.latitude}
                    longitude={event.place.longitude}
                    tiles={readSettings().MAP_TILES_URL}
                    label={t('map', { address: event.address })}
                  />
                )}
              </dd>
            </>
          )}
          {event.detailsHtml && (
            <>
              <dt>{t('details')}:</dt>
              <dd>
                <FormattedHtml html={event.detailsHtml} />
              </dd>
            </>
          )}
        </dl>
        {mayAnswer && (
          <form className={styles.answer} action={answerEvent}>
            <input type="hidden" name="id" value={event.id} />
            <b>{t('going')}</b>
            {(['yes', 'maybe', 'no'] as const).map((name) => (
              <button
                key={name}
                type="submit"
                className={name === given ? styles.chosen : styles.choice}
                name="answer"
                value={name}
                aria-pressed={name === given}
              >
                {t(`answers.${name}`)}
              </button>
            ))}
          </form>
        )}
        {mayJoin && (
          <form className={styles.answer} action={joinEvent}>
            <input type="hidden" name="id" value={event.id} />
            <span>{t('openToAll')}</span>
            <SmallButton>{t('join')}</SmallButton>
          </form>
        )}
      </Frame>
      <EventPhotos
        eventId={event.id}
        viewerId={viewerId}
        mayAdd={mayAddPhotos}
        uploading={params.upload === '1'}
      />
    </PageLayout>
  );
}
