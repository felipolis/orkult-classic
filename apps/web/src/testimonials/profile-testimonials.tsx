import type { Card } from '@orkult/contracts/profiles';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { testimonials } from '../server/testimonials.ts';
import { testimonialsLink } from './links.ts';
import styles from './profile-testimonials.module.css';
import { TestimonialItem } from './testimonial-item.tsx';
import { viewsOf } from './testimonial-view.ts';

/** How many show at the bottom of a profile; "ver todos" opens the rest [inferred]. */
const SHOWN = 5;

type ProfileTestimonialsProps = { owner: Card; viewerId: string; own: boolean };

/**
 * "Testimonials written about you will appear at the bottom of your profile page" (Help, 2008).
 * Without Recados the profile is drawn without them.
 */
export async function ProfileTestimonials({ owner, viewerId, own }: ProfileTestimonialsProps) {
  const t = await getTranslations('Testimonials');
  const list = await testimonials()
    .listTestimonials({ ownerId: owner.userId, viewerId, page: 1 })
    .catch(() => undefined);
  if (!list) return null;
  const accepted = await viewsOf(list.accepted.slice(0, SHOWN));
  const link = testimonialsLink(own ? undefined : owner.userId);
  return (
    <Frame
      title={
        <>
          {t('testimonials')}
          {!list.closed && ` (${list.acceptedTotal})`}
        </>
      }
      footer={list.acceptedTotal > SHOWN && <a href={link}>{t('seeAll')}</a>}
    >
      {accepted.length === 0 ? (
        <p className={styles.empty}>
          {t(own ? 'noneMine' : list.closed ? 'closed' : 'noneTheirs', { name: owner.firstName })}
        </p>
      ) : (
        <ul className={styles.list}>
          {accepted.map((testimonial) => (
            <TestimonialItem
              key={testimonial.id}
              testimonial={testimonial}
              shown="author"
              can="nothing"
              back={link}
            />
          ))}
        </ul>
      )}
    </Frame>
  );
}
