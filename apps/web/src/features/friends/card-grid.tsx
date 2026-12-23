import type { Card } from '@orkult/contracts/profiles';
import { profileLink } from '@/features/people/names.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import styles from './friends-box.module.css';

/** Up to nine people in rows of three, the photo and the first name under it. */
export function CardGrid({ cards }: { cards: Card[] }) {
  return (
    <ul className={styles.grid}>
      {cards.map((card) => (
        <li key={card.userId} className={styles.tile}>
          <a className={styles.thumb} href={profileLink(card.userId)}>
            <PersonPhoto card={card} size="small" />
          </a>
          <a href={profileLink(card.userId)}>{card.firstName}</a>
        </li>
      ))}
    </ul>
  );
}
