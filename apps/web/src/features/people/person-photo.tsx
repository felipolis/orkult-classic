import type { Card } from '@orkult/contracts/profiles';
import Image from 'next/image';
import { hidesUnsafe } from '@/features/moderation/safety-filter.ts';
import unsafeIcon from '@/features/moderation/unsafe.png';
import noPhoto from './images/no-photo.png';
import { fullName } from './names.ts';
import styles from './person-photo.module.css';

/** The small photo serves both small sizes: a scrap shows it smaller. */
const SIDES = { large: 200, small: 80, mini: 50 } as const;

type PersonPhotoProps = { card: Card; size: keyof typeof SIDES };

/**
 * The photo of a profile, already made to fit its square by Perfil, or the grey silhouette of
 * someone who has not put one, or the special icon of a profile marked unsafe.
 */
export async function PersonPhoto({ card, size }: PersonPhotoProps) {
  const path = (await hidesUnsafe(card.unsafe, card.userId))
    ? unsafeIcon
    : size === 'large'
      ? card.photo
      : card.smallPhoto;
  const side = SIDES[size];
  return (
    <Image
      className={styles.photo}
      src={path ?? noPhoto}
      width={side}
      height={side}
      alt={fullName(card)}
      // Perfil made it the right size: there is nothing for Next to do.
      unoptimized={typeof path === 'string'}
    />
  );
}
