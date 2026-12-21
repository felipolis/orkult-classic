import { type Guest, GuestAnswer } from '@orkult/contracts/events';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { profileLink } from '../people/names.ts';
import { cardsOf } from '../people/person.ts';
import { PersonPhoto } from '../people/person-photo.tsx';
import styles from './guests-box.module.css';

const SECTIONS = [
  ['yes', GuestAnswer.GUEST_ANSWER_YES],
  ['maybe', GuestAnswer.GUEST_ANSWER_MAYBE],
  ['no', GuestAnswer.GUEST_ANSWER_NO],
  ['none', GuestAnswer.GUEST_ANSWER_NONE],
] as const;

type GuestsBoxProps = { guests: Guest[]; viewerId: string };

/**
 * "convidados (5)" at the right of an event (nov/2008): "eu" with one's own answer, then
 * "confirmados", "talvez", "não vão" and "não responderam", each only when it has someone.
 */
export async function GuestsBox({ guests, viewerId }: GuestsBoxProps) {
  const t = await getTranslations('Guests');
  const cards = await cardsOf(guests.map(({ userId }) => userId));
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
      {SECTIONS.map(([name, answer]) => {
        const people = guests.flatMap(({ userId, answer: given }) => {
          const card = given === answer ? cardOf.get(userId) : undefined;
          return card ? [card] : [];
        });
        if (people.length === 0) return null;
        return (
          <section key={name}>
            <h3 className={styles.section}>
              {t(`sections.${name}`)} <span className={styles.count}>({people.length})</span>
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
          </section>
        );
      })}
    </Frame>
  );
}

export function answerName(answer: GuestAnswer): 'yes' | 'maybe' | 'no' | 'none' {
  switch (answer) {
    case GuestAnswer.GUEST_ANSWER_YES:
      return 'yes';
    case GuestAnswer.GUEST_ANSWER_MAYBE:
      return 'maybe';
    case GuestAnswer.GUEST_ANSWER_NO:
      return 'no';
    default:
      return 'none';
  }
}
