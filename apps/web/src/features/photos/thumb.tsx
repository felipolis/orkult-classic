import type { PhotoFiles } from '@orkult/contracts/media';
import Image from 'next/image';
import { hidesUnsafe } from '@/features/moderation/safety-filter.ts';
import unsafeIcon from '@/features/moderation/unsafe.png';
import styles from './thumb.module.css';

type ThumbProps = {
  files: PhotoFiles | undefined;
  alt: string;
  size?: 'thumb' | 'large';
  /** A photo the staff marked unsafe, and whose it is: the owner always sees their own. */
  unsafe: boolean;
  ownerId: string;
};

/**
 * A photo of an album, from its signed address, or the grey box of an album still without
 * one, or the special icon of a photo marked unsafe. Mídia made each size already: the browser
 * only shows it.
 */
export async function Thumb({ files, alt, size = 'thumb', unsafe, ownerId }: ThumbProps) {
  if (await hidesUnsafe(unsafe, ownerId))
    return <Image className={styles.icon} src={unsafeIcon} alt={alt} />;
  if (!files) return <span className={styles.empty} role="img" aria-label={alt} />;
  // biome-ignore lint/performance/noImgElement: a signed address of our own bucket, already sized.
  return <img className={styles[size]} src={files[size]} alt={alt} />;
}
