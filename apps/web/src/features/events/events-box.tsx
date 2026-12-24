import { News } from '@orkult/contracts/events';
import { Frame } from '@orkult/ui';
import Image from 'next/image';
import { getFormatter, getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import calendarIcon from '@/features/communities/icons/events.png';
import { fullName } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { events } from '@/server/events.ts';
import { clockOf, msOf } from './days.ts';
import styles from './events-box.module.css';
import { eventLink, eventsLink } from './links.ts';

/**
 * "eventos" on the home [inferred: 2008 told of invitations on the home, but no capture shows
 * how]: invitations still unanswered, new answers to one's own events, and the events one was
 * invited to that changed or were cancelled. Opening the event takes it away.
 */
export async function EventsBox({ userId }: { userId: string }) {
  const { news } = await events()
    .eventsBox({ userId })
    .catch((error: unknown) => {
      console.error('Eventos did not answer:', error);
      return { news: [] };
    });
  if (news.length === 0) return null;
  const t = await getTranslations('EventsBox');
  const format = await getFormatter();
  const owners = await cardsOf([...new Set(news.map(({ ownerId }) => ownerId))]);
  const nameOf = new Map(owners.map((card) => [card.userId, fullName(card)]));

  return (
    <Frame title={t('title')} footer={<a href={eventsLink()}>{t('seeMine')}</a>}>
      <ul className={styles.news}>
        {news.map((item) => {
          const owner = nameOf.get(item.ownerId) ?? t('someone');
          const parts = {
            event: (chunks: ReactNode) => <a href={eventLink(item.eventId)}>{chunks}</a>,
            title: item.title,
            name: owner,
            count: item.answers,
          };
          return (
            <li key={`${item.eventId}:${item.news}`}>
              <Image src={calendarIcon} width={16} height={16} alt="" />
              <span>
                {item.news === News.NEWS_INVITED && t.rich('invited', parts)}
                {item.news === News.NEWS_ANSWERS && t.rich('answers', parts)}
                {item.news === News.NEWS_CHANGED && t.rich('changed', parts)}
                {item.news === News.NEWS_CANCELLED && t.rich('cancelled', parts)}{' '}
                <span className={styles.day}>
                  {format.dateTime(msOf(item.date), {
                    timeZone: 'UTC',
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                  {item.time &&
                    `, ${format.dateTime(clockOf(item.time), { timeZone: 'UTC', timeStyle: 'short' })}`}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}
