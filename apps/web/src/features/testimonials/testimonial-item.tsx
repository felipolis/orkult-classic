import { SmallButton } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { PersonPhoto } from '@/features/people/person-photo.tsx';
import { ScrapTime } from '@/features/scraps/scrap-time.tsx';
import { answerTestimonial, removeTestimonial } from './actions.ts';
import styles from './testimonial-item.module.css';
import type { TestimonialView } from './testimonial-view.ts';

type TestimonialItemProps = {
  testimonial: TestimonialView;
  /** Whose photo and name lead the line: the author on a profile, the owner in "what I wrote". */
  shown: 'author' | 'owner';
  /** What the person signed in may do with it. */
  can: 'answer' | 'remove' | 'nothing';
  /** The page to come back to after "remover". */
  back: string;
};

/** A testimonial of a list: the photo, "Nome:", the text, when, and what can be done with it. */
export async function TestimonialItem({ testimonial, shown, can, back }: TestimonialItemProps) {
  const t = await getTranslations('Testimonials');
  const person = testimonial[shown];
  return (
    <li className={styles.testimonial}>
      <a className={styles.photo} href={profileLink(person.userId)}>
        <PersonPhoto card={person} size="mini" />
      </a>
      <div className={styles.body}>
        <a className={styles.name} href={profileLink(person.userId)}>
          {fullName(person)}
        </a>
        :
        <FormattedHtml html={testimonial.html} />
        {shown === 'owner' && !testimonial.accepted && (
          <p className={styles.waiting}>{t('waitingAnswer')}</p>
        )}
      </div>
      <div className={styles.side}>
        <ScrapTime sentAt={testimonial.writtenAt} />
        {can === 'answer' && (
          <form action={answerTestimonial} className={styles.answer}>
            <input type="hidden" name="id" value={testimonial.id} />
            <SmallButton name="answer" value="accept">
              {t('accept')}
            </SmallButton>
            <SmallButton name="answer" value="decline">
              {t('decline')}
            </SmallButton>
          </form>
        )}
        {can === 'remove' && (
          <form action={removeTestimonial}>
            <input type="hidden" name="id" value={testimonial.id} />
            <input type="hidden" name="back" value={back} />
            <SmallButton>{t('remove')}</SmallButton>
          </form>
        )}
      </div>
    </li>
  );
}
