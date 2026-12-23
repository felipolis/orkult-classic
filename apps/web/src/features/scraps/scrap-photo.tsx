import Image from 'next/image';
import { useTranslations } from 'next-intl';
import unsafeIcon from '@/features/moderation/unsafe.png';
import styles from './scrap-photo.module.css';
import type { ScrapPhoto as Photo } from './scrap-view.ts';

/** In a scrap the photo shows no wider than this, as the scrapbook column of 2008 allowed. */
const WIDEST = 400;

/** The photo of "adicionar foto", under the text of the scrap, or the icon of one marked unsafe. */
export function ScrapPhoto({ photo }: { photo: Photo }) {
  const t = useTranslations('ScrapForm');
  if (!photo.ready) return <p className={styles.processing}>{t('photoProcessing')}</p>;
  if (photo.hidden) return <Image className={styles.unsafe} src={unsafeIcon} alt={t('photoAlt')} />;
  const width = Math.min(photo.width, WIDEST);
  return (
    // biome-ignore lint/performance/noImgElement: a signed address of our own bucket, already sized.
    <img
      className={styles.photo}
      src={photo.large}
      alt={t('photoAlt')}
      width={width}
      height={Math.round((photo.height * width) / photo.width)}
    />
  );
}
