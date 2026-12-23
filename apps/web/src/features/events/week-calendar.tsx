import type { EventInWeek } from '@orkult/contracts/events';
import Image from 'next/image';
import { getFormatter, getTranslations } from 'next-intl/server';
import calendarIcon from '@/features/communities/icons/events.png';
import { addDays, clockOf, msOf } from './days.ts';
import { eventLink, eventsLink } from './links.ts';
import styles from './week-calendar.module.css';

type WeekCalendarProps = {
  /** Whose events; none for one's own. */
  uid?: string;
  /** The Sunday the week starts on. */
  from: string;
  /** The Sunday of this week, where the calendar icon goes back to. */
  thisWeek: string;
  events: EventInWeek[];
};

/**
 * The week of "Navneet's events" (oct/2008): the arrows, "October 26, 2008 - November 1, 2008"
 * with the calendar, and the seven days one under the other, each with its events.
 */
export async function WeekCalendar({ uid, from, thisWeek, events }: WeekCalendarProps) {
  const t = await getTranslations('Events');
  const format = await getFormatter();
  const utc = { timeZone: 'UTC' } as const;
  const days = Array.from({ length: 7 }, (_, index) => addDays(from, index));
  const long = (day: string) => format.dateTime(msOf(day), { ...utc, dateStyle: 'long' });
  const last = days[6] ?? from;

  return (
    <div className={styles.week}>
      <div className={styles.head}>
        <a className={styles.arrow} href={eventsLink(uid, addDays(from, -7))} title={t('before')}>
          <span aria-hidden>◀</span>
          <span className={styles.hidden}>{t('before')}</span>
        </a>
        <a className={styles.arrow} href={eventsLink(uid, addDays(from, 7))} title={t('after')}>
          <span aria-hidden>▶</span>
          <span className={styles.hidden}>{t('after')}</span>
        </a>
        <h2 className={styles.range}>
          {long(from)} - {long(last)}
        </h2>
        {from !== thisWeek && (
          <a href={eventsLink(uid)} title={t('thisWeek')}>
            <Image src={calendarIcon} width={16} height={16} alt={t('thisWeek')} />
          </a>
        )}
      </div>
      <ol className={styles.days}>
        {days.map((day) => {
          const ofDay = events.filter((event) => event.date === day);
          return (
            <li key={day} className={styles.day}>
              <span className={styles.when}>
                <span>{format.dateTime(msOf(day), { ...utc, month: 'short' })}</span>
                <b>{format.dateTime(msOf(day), { ...utc, weekday: 'short' })}</b>
                <span className={styles.number}>
                  {format.dateTime(msOf(day), { ...utc, day: 'numeric' })}
                </span>
              </span>
              <ul className={styles.events}>
                {ofDay.map((event) => (
                  <li key={event.id} className={event.cancelled ? styles.cancelled : undefined}>
                    {event.time && (
                      <span className={styles.time}>
                        {format.dateTime(clockOf(event.time), { ...utc, timeStyle: 'short' })}
                      </span>
                    )}
                    <a href={eventLink(event.id)}>{event.title}</a>
                    {event.cancelled && <span> ({t('cancelled')})</span>}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
