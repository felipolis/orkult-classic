import type { Photo } from '@orkult/contracts/communities';
import Image from 'next/image';
import { hidesUnsafe } from '@/features/moderation/safety-filter.ts';
import unsafeIcon from '@/features/moderation/unsafe.png';
import styles from './community-photo.module.css';
import noPhoto from './images/no-photo.png';

const SIDES = { large: 200, small: 80 } as const;

/** What a card and a whole community both tell. */
type Pictured = { name: string; photo?: Photo | undefined; unsafe: boolean; ownerId?: string };

type CommunityPhotoProps = { community: Pictured; size: keyof typeof SIDES };

/**
 * The photo of a community, made to fit by Comunidades, or the grey picture of one without, or
 * the special icon of one marked unsafe.
 */
export async function CommunityPhoto({ community, size }: CommunityPhotoProps) {
  const path = (await hidesUnsafe(community.unsafe, community.ownerId))
    ? unsafeIcon
    : community.photo?.[size];
  const side = SIDES[size];
  return (
    <Image
      className={styles.photo}
      src={path ?? noPhoto}
      width={side}
      height={side}
      alt={community.name}
      unoptimized={typeof path === 'string'}
    />
  );
}
