import Image from 'next/image';
import { getTranslations } from 'next-intl/server';
import star from './icons/star.png';
import emptyStar from './icons/star-empty.png';
import styles from './stars.module.css';

/** Five stars, as the directory of 2008 shows them; the rating comes in tenths of a star. */
export async function Stars({ tenths }: { tenths: number }) {
  const t = await getTranslations('Apps');
  const whole = Math.round(tenths / 10);
  return (
    <span className={styles.stars} role="img" aria-label={t('rating', { stars: tenths / 10 })}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Image key={n} src={n <= whole ? star : emptyStar} width={11} height={11} alt="" />
      ))}
    </span>
  );
}
