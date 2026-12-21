import { Relation } from '@orkult/contracts/friends';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { LiveRedraw } from '../../live/use-live-redraw.ts';
import { PageLayout } from '../../page/page-layout.tsx';
import { fullName, profileLink } from '../../people/names.ts';
import { pageOwner } from '../../people/owner.ts';
import { relationBetween } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { testimonials } from '../../server/testimonials.ts';
import { testimonialsLink, writeTestimonialLink } from '../../testimonials/links.ts';
import { TestimonialItem } from '../../testimonials/testimonial-item.tsx';
import { viewsOf } from '../../testimonials/testimonial-view.ts';
import styles from './testimonials.module.css';

type TestimonialsPageProps = { searchParams: Promise<{ uid?: string }> };

export async function generateMetadata({ searchParams }: TestimonialsPageProps): Promise<Metadata> {
  const t = await getTranslations('Testimonials');
  const page = await pageOwner((await searchParams).uid);
  if (!page) return { title: (await getTranslations('NotFound'))('title') };
  return { title: page.own ? t('mine') : t('theirs', { name: fullName(page.owner.card) }) };
}

/**
 * Someone's testimonials (ProfileT.aspx): the accepted ones, newest first. On one's own page,
 * first the ones waiting for an answer, with "aceitar" and "recusar".
 */
export default async function TestimonialsPage({ searchParams }: TestimonialsPageProps) {
  const page = await pageOwner((await searchParams).uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Testimonials');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const [list, relation] = await Promise.all([
    testimonials().listTestimonials({ ownerId, viewerId }),
    own ? undefined : relationBetween(viewerId, ownerId),
  ]);
  const [accepted, waiting] = await Promise.all([viewsOf(list.accepted), viewsOf(list.waiting)]);
  const back = testimonialsLink(own ? undefined : ownerId);
  const canWrite = relation?.relation === Relation.RELATION_FRIEND;
  const title = own ? t('mine') : t('theirs', { name: fullName(owner.card) });

  return (
    <PageLayout
      signedInAs={person.account.email}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      {own && <LiveRedraw />}
      <Frame
        title={list.closed ? title : `${title} (${accepted.length})`}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt;{' '}
            {own ? (
              t('mine')
            ) : (
              <>
                <a href={profileLink(ownerId)}>{fullName(owner.card)}</a> &gt; {t('testimonials')}
              </>
            )}
          </>
        }
      >
        <div className={styles.toolbar}>
          {own && <a href={testimonialsLink('written')}>{t('written')}</a>}
          {canWrite && (
            <a href={writeTestimonialLink(ownerId)}>{t('write', { name: owner.card.firstName })}</a>
          )}
        </div>
        {waiting.length > 0 && (
          <section className={styles.waiting}>
            <h2>{t('waiting', { count: waiting.length })}</h2>
            <p className={styles.note}>{t('waitingNote')}</p>
            <ul className={styles.list}>
              {waiting.map((testimonial) => (
                <TestimonialItem
                  key={testimonial.id}
                  testimonial={testimonial}
                  shown="author"
                  can="answer"
                  back={back}
                />
              ))}
            </ul>
          </section>
        )}
        {accepted.length === 0 ? (
          <p className={styles.empty}>
            {t(own ? 'noneMine' : list.closed ? 'closed' : 'noneTheirs', {
              name: owner.card.firstName,
            })}
          </p>
        ) : (
          <ul className={styles.list}>
            {accepted.map((testimonial) => (
              <TestimonialItem
                key={testimonial.id}
                testimonial={testimonial}
                shown="author"
                can={own || testimonial.authorId === viewerId ? 'remove' : 'nothing'}
                back={back}
              />
            ))}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}
