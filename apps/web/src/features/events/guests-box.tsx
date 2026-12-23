import type { Guest } from '@orkult/contracts/events';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { profileLink } from '@/features/people/names.ts';
import { cardsOf } from '@/features/people/person.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { ANSWER_NAMES, answerName, idsWhoAnswered } from './guests.ts';
import styles from './guests-box.module.css';
import { guestsLink } from './links.ts';

/** How many of each answer show in the column; "ver todos" opens the rest [inferred]. */
const SHOWN = 10;

type GuestsBoxProps = { eventId: string; guests: Guest[]; viewerId: string };

/**
 * "convidados (5)" at the right of an event (nov/2008): "eu" with one's own answer, then
 * "confirmados", "talvez", "não vão" and "não responderam", each only when it has someone.
 */
export async function GuestsBox({ eventId, guests, viewerId }: GuestsBoxProps) {
  const t = await getTranslations('Guests');
  const sections = ANSWER_NAMES.map((name) => ({ name, ids: idsWhoAnswered(guests, name) }));
  const cards = await cardsOf(sections.flatMap(({ ids }) => ids.slice(0, SHOWN)));
  const cardOf = new Map(cards.map((card) => [card.userId, card]));
  const mine = guests.find(({ userId }) => userId === viewerId);
  const title = (
    <>
      {t('title')} <span className={styles.count}>({guests.length})</span>
    </>
  );

  return (
    <Frame title={title}>
      {mine && (
        <section>
          <h3 className={styles.section}>{t('me')}</h3>
          <p className={styles.mine}>{t(`answers.${answerName(mine.answer)}`)}</p>
        </section>
      )}
      {sections.map(({ name, ids }) => {
        const people = ids.slice(0, SHOWN).flatMap((id) => cardOf.get(id) ?? []);
        if (people.length === 0) return null;
        return (
          <section key={name}>
            <h3 className={styles.section}>
              {t(`sections.${name}`)} <span className={styles.count}>({ids.length})</span>
            </h3>
            <ul className={styles.people}>
              {people.map((card) => (
                <li key={card.userId}>
                  <a className={styles.photo} href={profileLink(card.userId)}>
                    <PersonPhoto card={card} size="mini" />
                  </a>
                  <a href={profileLink(card.userId)}>
                    {card.firstName} {card.lastName}
                  </a>
                </li>
              ))}
            </ul>
            {ids.length > SHOWN && (
              <p className={styles.all}>
                <a href={guestsLink(eventId, name)}>{t('seeAll')}</a>
              </p>
            )}
          </section>
        );
      })}
    </Frame>
  );
}
