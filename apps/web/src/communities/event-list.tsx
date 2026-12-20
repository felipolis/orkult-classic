import type { Event } from '@orkult/contracts/communities';
import { SmallButton } from '@orkult/ui';
import { getFormatter, getNow, getTranslations } from 'next-intl/server';
import { fullName, profileLink } from '../people/names.ts';
import { cardsOf } from '../people/person.ts';
import { deleteEvent } from './actions.ts';
import styles from './event-list.module.css';

type EventListProps = {
  events: Event[];
  /** Who may take an event away: its author, the owner and moderators. Without it, nobody here. */
  remover?: { viewerId: string; moderates: boolean };
};

/**
 * Events of the community, those still to come first: when, where and what [the labels "data",
 * "onde" and "detalhes" are those of the events of nov/2008; the list itself is inferred].
 */
export async function EventList({ events, remover }: EventListProps) {
  const t = await getTranslations('CommunityEvents');
  const format = await getFormatter();
  const now = (await getNow()).getTime();
  const cards = await cardsOf([...new Set(events.map(({ authorId }) => authorId))]);
  const cardOf = new Map(cards.map((card) => [card.userId, card]));

  return (
    <ul className={styles.events}>
      {events.map((event) => {
        const author = cardOf.get(event.authorId);
        const past = event.startsAt < now;
        return (
          <li key={event.id} className={past ? styles.past : undefined}>
            <p className={styles.title}>
              {event.title}
              {past && <span className={styles.tag}> ({t('past')})</span>}
            </p>
            <dl className={styles.facts}>
              <dt>{t('when')}:</dt>
              <dd>{format.dateTime(event.startsAt, { dateStyle: 'full', timeStyle: 'short' })}</dd>
              {event.place && (
                <>
                  <dt>{t('where')}:</dt>
                  <dd>{event.place}</dd>
                </>
              )}
              {event.description && (
                <>
                  <dt>{t('details')}:</dt>
                  <dd className={styles.description}>{event.description}</dd>
                </>
              )}
              {author && (
                <>
                  <dt>{t('by')}:</dt>
                  <dd>
                    <a href={profileLink(author.userId)}>{fullName(author)}</a>
                  </dd>
                </>
              )}
            </dl>
            {remover && (remover.moderates || remover.viewerId === event.authorId) && (
              <form action={deleteEvent} className={styles.remove}>
                <input type="hidden" name="cmm" value={event.communityId} />
                <input type="hidden" name="event" value={event.id} />
                <SmallButton>{t('delete')}</SmallButton>
              </form>
            )}
          </li>
        );
      })}
    </ul>
  );
}
