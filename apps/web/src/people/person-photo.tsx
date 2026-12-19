import type { Card } from '@orkult/contracts/profiles';
import Image from 'next/image';
import noPhoto from './images/no-photo.png';
import { fullName } from './names.ts';
import styles from './person-photo.module.css';

/** The small photo serves both small sizes: a scrap shows it smaller. */
const SIDES = { large: 200, small: 80, mini: 50 } as const;

type PersonPhotoProps = { card: Card; size: keyof typeof SIDES };

/**
 * The photo of a profile, already made to fit its square by Perfil, or the grey silhouette of
 * someone who has not put one.
 */
export function PersonPhoto({ card, size }: PersonPhotoProps) {
  const path = size === 'large' ? card.photo : card.smallPhoto;
  const side = SIDES[size];
  return (
    <Image
      className={styles.photo}
      src={path ?? noPhoto}
      width={side}
      height={side}
      alt={fullName(card)}
      // Perfil made it the right size: there is nothing for Next to do.
      unoptimized={path !== undefined}
    />
  );
}
