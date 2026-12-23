import type { Topic } from '@orkult/contracts/communities';
import { getFormatter, getTranslations } from 'next-intl/server';
import { profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { topicLink } from '../links.ts';
import { SpamBox } from '../report-spam.tsx';
import styles from './topic-table.module.css';

type TopicTableProps = {
  topics: Topic[];
  /** On the page of the forum, a box beside each, to report them as spam. */
  selectable?: boolean;
};

/**
 * The topics of a forum, the one with the latest post first: "tópico", "postagens" and
 * "última postagem" (CommTopics of 2008, its look inferred).
 */
export async function TopicTable({ topics, selectable }: TopicTableProps) {
  const t = await getTranslations('Forum');
  const format = await getFormatter();
  const authorIds = topics.map(({ lastAuthorId }) => lastAuthorId).filter(Boolean);
  const cards = await cardsOf([...new Set(authorIds)]);
  const nameOf = new Map(cards.map((card) => [card.userId, card.firstName]));

  return (
    <table className={styles.topics}>
      <thead>
        <tr>
          {selectable && <th />}
          <th>{t('topic')}</th>
          <th className={styles.number}>{t('posts')}</th>
          <th>{t('lastPost')}</th>
        </tr>
      </thead>
      <tbody>
        {topics.map((topic) => {
          const author = nameOf.get(topic.lastAuthorId);
          return (
            <tr key={topic.id}>
              {selectable && (
                <td className={styles.box}>
                  <SpamBox id={topic.id} label={topic.title} />
                </td>
              )}
              <td className={styles.title}>
                <a href={topicLink(topic.id)}>{topic.title}</a>
              </td>
              <td className={styles.number}>{topic.postCount}</td>
              <td className={styles.last}>
                <a href={topicLink(topic.id, 'last')}>
                  {format.dateTime(topic.lastPostAt, { dateStyle: 'short', timeStyle: 'short' })}
                </a>
                {topic.lastAnonymous && (
                  <>
                    {' '}
                    {t('by')} {t('anonymous')}
                  </>
                )}
                {author && (
                  <>
                    {' '}
                    {t('by')} <a href={profileLink(topic.lastAuthorId)}>{author}</a>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
