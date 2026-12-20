import type { Photo } from '@orkult/contracts/communities';
import Image from 'next/image';
import styles from './community-photo.module.css';
import noPhoto from './images/no-photo.png';

const SIDES = { large: 200, small: 80 } as const;

type CommunityPhotoProps = { photo: Photo | undefined; name: string; size: keyof typeof SIDES };

/** The photo of a community, made to fit by Comunidades, or the grey picture of one without. */
export function CommunityPhoto({ photo, name, size }: CommunityPhotoProps) {
  const path = photo?.[size];
  const side = SIDES[size];
  return (
    <Image
      className={styles.photo}
      src={path ?? noPhoto}
      width={side}
      height={side}
      alt={name}
      unoptimized={path !== undefined}
    />
  );
}
