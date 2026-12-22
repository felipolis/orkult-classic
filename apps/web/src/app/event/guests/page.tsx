import { PER_PAGE } from '@orkult/contracts/community-rules';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageNav, pageOf } from '../../../communities/page-nav.tsx';
import { ANSWER_NAMES, idsWhoAnswered } from '../../../events/guests.ts';
import { eventLink, eventsLink, guestsLink } from '../../../events/links.ts';
import { PageLayout } from '../../../page/page-layout.tsx';
import { fullName, profileLink } from '../../../people/names.ts';
import { cardsOf, requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { PersonPhoto } from '../../../people/person-photo.tsx';
import { unlessInvalid } from '../../../server/connect.ts';
import { events } from '../../../server/events.ts';
import styles from './guests.module.css';

type GuestsPageProps = {
  searchParams: Promise<{ id?: string; answer?: string; page?: string }>;
};

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Guests'))('title') };
}

/** "ver todos" of one answer in the column of an event, in pages as the members of a community. */
export default async function GuestsPage({ searchParams }: GuestsPageProps) {
  const params = await searchParams;
  const { account, profile } = await requirePerson();
  const { event } = await unlessInvalid(
    events().getEvent({ viewerId: account.userId, eventId: params.id ?? '', opened: false }),
    { event: undefined },
  );
  const name = ANSWER_NAMES.find((known) => known === params.answer);
  if (!event || !name) notFound();
  const t = await getTranslations('Guests');
  const page = pageOf(params.page);
  const ids = idsWhoAnswered(event.guests, name);
  const people = await cardsOf(ids.slice((page - 1) * PER_PAGE, page * PER_PAGE));

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame
        title={`${t(`sections.${name}`)} (${ids.length})`}
        heading="h1"
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={eventsLink()}>{t('events')}</a> &gt;{' '}
            <a href={eventLink(event.id)}>{event.title}</a> &gt; {t(`sections.${name}`)}
          </>
        }
      >
        <PageNav page={page} total={ids.length} link={(to) => guestsLink(event.id, name, to)} />
        <ul className={styles.guests}>
          {people.map((card) => (
            <li key={card.userId}>
              <a href={profileLink(card.userId)}>
                <PersonPhoto card={card} size="mini" />
              </a>
              <a href={profileLink(card.userId)}>{fullName(card)}</a>
            </li>
          ))}
        </ul>
      </Frame>
    </PageLayout>
  );
}
