import type { Event } from '@orkult/contracts/communities';
import { getFormatter, getNow, getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import type { CommunityView } from '../community.ts';
import { eventLink } from '../links.ts';
import { ManageIcon } from '../manage-icon.tsx';
import { SpamBox } from '../report-spam.tsx';
import styles from './event-list.module.css';

type EventListProps = {
  events: Event[];
  view: CommunityView;
  /** On the page of the events, a box beside each, to report them as spam. */
  selectable?: boolean;
};

/**
 * Events of the community, those still to come first: when, where and what [the labels "data",
 * "onde" and "detalhes" are those of the events of nov/2008; the list itself is inferred].
 */
export async function EventList({ events, view, selectable }: EventListProps) {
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
              {selectable && (
                <>
                  <SpamBox id={event.id} label={event.title} />{' '}
                </>
              )}
              <a href={eventLink(event.id)}>{event.title}</a>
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
                  <dd>
                    <FormattedHtml html={event.descriptionHtml} />
                  </dd>
                </>
              )}
              {author && (
                <>
                  <dt>{t('by')}:</dt>
                  <dd>
                    <a href={profileLink(author.userId)}>{fullName(author)}</a>
                    <ManageIcon view={view} userId={author.userId} name={author.firstName} />
                  </dd>
                </>
              )}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
