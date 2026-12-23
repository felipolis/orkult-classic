import type { Card as CommunityCard } from '@orkult/contracts/communities';
import type { Card as PersonCard } from '@orkult/contracts/profiles';
import { Closeness, type Result } from '@orkult/contracts/search';
import Image from 'next/image';
import { getFormatter, getTranslations } from 'next-intl/server';
import { CommunityPhoto } from '@/features/communities/community-photo.tsx';
import forumIcon from '@/features/communities/icons/forum.png';
import { communityLink, topicLink } from '@/features/communities/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { communities } from '@/server/communities.ts';
import globeIcon from './icons/globe.png';
import type { FilterLabels } from './labels.ts';
import styles from './result-list.module.css';

type ResultListProps = { results: Result[]; labels: FilterLabels };

/**
 * The results of a page, each kind as its own: a community as in nov/2008, with its category,
 * members, place and description; a person and a topic in the same manner [inferred]. Names and
 * photos are asked now, so a result shows what its owner shows today; one gone since is left out.
 */
export async function ResultList({ results, labels }: ResultListProps) {
  const t = await getTranslations('Search');
  const format = await getFormatter();
  const [people, groups] = await Promise.all([
    cardsOf(
      results.flatMap(({ result }) => (result?.$case === 'person' ? [result.value.userId] : [])),
    ),
    communityCards(results),
  ]);
  const personCard = new Map<string, PersonCard>(people.map((card) => [card.userId, card]));
  const communityCard = new Map<string, CommunityCard>(groups.map((card) => [card.id, card]));
  const place = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(', ');

  return (
    <ul className={styles.results}>
      {/* One left before the index heard of it has no card, and is left out of the page. */}
      {results.map(({ result }) => {
        switch (result?.$case) {
          case 'person': {
            const { userId, city, state, country, closeness } = result.value;
            const card = personCard.get(userId);
            if (!card) return null;
            return (
              <li key={userId}>
                <a className={styles.photo} href={profileLink(userId)}>
                  <PersonPhoto card={card} size="small" />
                </a>
                <div className={styles.about}>
                  <a className={styles.name} href={profileLink(userId)}>
                    {fullName(card)}
                  </a>
                  {closeness !== Closeness.CLOSENESS_NONE && (
                    <span className={styles.close}>
                      {t(closeness === Closeness.CLOSENESS_FRIEND ? 'friend' : 'friendOfFriend')}
                    </span>
                  )}
                  {(city || state || country) && (
                    <span className={styles.detail}>
                      {t('place', {
                        place: place(city, state, country && labels.country(country)),
                      })}
                    </span>
                  )}
                </div>
                <span className={styles.kind}>
                  {country
                    ? t('kindIn', { kind: t('person'), place: labels.country(country) })
                    : t('person')}
                </span>
              </li>
            );
          }
          case 'community': {
            const { communityId, category, country, excerpt } = result.value;
            const card = communityCard.get(communityId);
            if (!card) return null;
            return (
              <li key={communityId}>
                <a className={styles.photo} href={communityLink(communityId)}>
                  <CommunityPhoto community={card} size="small" />
                </a>
                <div className={styles.about}>
                  <a className={styles.name} href={communityLink(communityId)}>
                    <Image src={globeIcon} alt="" width={16} height={16} />
                    {card.name}
                  </a>
                  <span className={styles.detail}>
                    {t('category', {
                      category: labels.category(category),
                      members: format.number(card.memberCount),
                    })}
                  </span>
                  <span className={styles.detail}>
                    {t('place', { place: labels.country(country) })}
                  </span>
                  <p className={styles.excerpt}>{excerpt}</p>
                </div>
                <span className={styles.kind}>
                  {t('kindIn', { kind: t('community'), place: labels.country(country) })}
                </span>
              </li>
            );
          }
          case 'topic': {
            const { topicId, communityId, title, excerpt, postCount, lastPostAt } = result.value;
            const community = communityCard.get(communityId);
            if (!community) return null;
            return (
              <li key={topicId}>
                <span className={styles.icon}>
                  <Image src={forumIcon} alt="" width={16} height={16} />
                </span>
                <div className={styles.about}>
                  <a className={styles.name} href={topicLink(topicId)}>
                    {title}
                  </a>
                  <span className={styles.detail}>
                    {t.rich('inCommunity', {
                      community: () => <a href={communityLink(communityId)}>{community.name}</a>,
                    })}
                  </span>
                  <span className={styles.detail}>
                    {t('posts', {
                      count: postCount,
                      last: format.dateTime(lastPostAt, { dateStyle: 'short', timeStyle: 'short' }),
                    })}
                  </span>
                  <p className={styles.excerpt}>{excerpt}</p>
                </div>
                <span className={styles.kind}>{t('topic')}</span>
              </li>
            );
          }
          default:
            return null;
        }
      })}
    </ul>
  );
}

/** The communities of the page, and those whose topics it has. */
async function communityCards(results: Result[]): Promise<CommunityCard[]> {
  const ids = new Set(
    results.flatMap(({ result }) =>
      result?.$case === 'community' || result?.$case === 'topic' ? [result.value.communityId] : [],
    ),
  );
  if (!ids.size) return [];
  const { cards } = await communities().getCards({ communityIds: [...ids] });
  return cards;
}
