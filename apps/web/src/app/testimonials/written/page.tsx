import { TESTIMONIALS_PER_PAGE } from '@orkult/contracts/scrap-rules';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageNav, pageOf } from '../../../communities/page-nav.tsx';
import { PageLayout } from '../../../page/page-layout.tsx';
import { requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { testimonials } from '../../../server/testimonials.ts';
import { testimonialsLink } from '../../../testimonials/links.ts';
import { TestimonialItem } from '../../../testimonials/testimonial-item.tsx';
import { viewsOf } from '../../../testimonials/testimonial-view.ts';
import styles from '../testimonials.module.css';

type WrittenPageProps = { searchParams: Promise<{ page?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Testimonials'))('writtenTitle') };
}

/** What the person signed in wrote about friends, waiting or accepted, each with "remover". */
export default async function WrittenPage({ searchParams }: WrittenPageProps) {
  const { account, profile } = await requirePerson();
  const t = await getTranslations('Testimonials');
  const number = pageOf((await searchParams).page);
  const { written, total } = await testimonials().listWritten({
    authorId: account.userId,
    page: number,
  });
  const views = await viewsOf(written);
  const back = testimonialsLink('written', number);

  return (
    <PageLayout signedInAs={account.email} side={<PersonColumn owner={profile} />}>
      <Frame
        title={`${t('writtenTitle')} (${total})`}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt; <a href={testimonialsLink()}>{t('mine')}</a> &gt;{' '}
            {t('writtenTitle')}
          </>
        }
      >
        {total === 0 ? (
          <p className={styles.empty}>{t('noneWritten')}</p>
        ) : (
          <>
            <PageNav
              page={number}
              total={total}
              link={(to) => testimonialsLink('written', to)}
              perPage={TESTIMONIALS_PER_PAGE}
            />
            <ul className={styles.list}>
              {views.map((testimonial) => (
                <TestimonialItem
                  key={testimonial.id}
                  testimonial={testimonial}
                  shown="owner"
                  can="remove"
                  back={back}
                />
              ))}
            </ul>
          </>
        )}
      </Frame>
    </PageLayout>
  );
}
