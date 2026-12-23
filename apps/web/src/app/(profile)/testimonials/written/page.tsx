import { TESTIMONIALS_PER_PAGE } from '@orkult/contracts/scrap-rules';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import styles from '@/app/(profile)/testimonials/testimonials.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { testimonialsLink } from '@/features/testimonials/links.ts';
import { TestimonialItem } from '@/features/testimonials/testimonial-item.tsx';
import { viewsOf } from '@/features/testimonials/testimonial-view.ts';
import { testimonials } from '@/server/testimonials.ts';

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
    <PageLayout signedInAs={account} side={<PersonColumn owner={profile} />}>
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
