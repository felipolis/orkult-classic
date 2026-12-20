import { getTranslations } from 'next-intl/server';
import { testimonials } from '../server/testimonials.ts';
import { testimonialsLink } from './links.ts';
import styles from './waiting-testimonials.module.css';

/** On the home page, while friends' testimonials wait for an answer [the wording is inferred]. */
export async function WaitingTestimonials({ ownerId }: { ownerId: string }) {
  const t = await getTranslations('Testimonials');
  const waiting = await testimonials()
    .countWaiting({ ownerId })
    .catch(() => undefined);
  if (!waiting?.total) return null;
  return (
    <p className={styles.notice}>
      <a href={testimonialsLink()}>{t('waitingHome', { count: waiting.total })}</a>
    </p>
  );
}
