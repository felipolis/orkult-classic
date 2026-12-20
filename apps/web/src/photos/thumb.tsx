import type { PhotoFiles } from '@orkult/contracts/media';
import styles from './thumb.module.css';

type ThumbProps = { files: PhotoFiles | undefined; alt: string; size?: 'thumb' | 'large' };

/**
 * A photo of an album, from its signed address, or the grey box of an album still without
 * one. Mídia made each size already: the browser only shows it.
 */
export function Thumb({ files, alt, size = 'thumb' }: ThumbProps) {
  if (!files) return <span className={styles.empty} role="img" aria-label={alt} />;
  // biome-ignore lint/performance/noImgElement: a signed address of our own bucket, already sized.
  return <img className={styles[size]} src={files[size]} alt={alt} />;
}
