import { Relation } from '@orkult/contracts/friends';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import styles from '@/app/(profile)/testimonials/testimonials.module.css';
import { PageLayout } from '@/components/page-layout.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { testimonialsLink } from '@/features/testimonials/links.ts';
import { WriteForm } from '@/features/testimonials/write-form.tsx';

type WritePageProps = { searchParams: Promise<{ uid?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('WriteTestimonial'))('title') };
}

/** TestimonialWrite.aspx: only about a friend, never about oneself. */
export default async function WritePage({ searchParams }: WritePageProps) {
  const { uid } = await searchParams;
  const page = await pageOwner(uid);
  if (!page || page.own) notFound();
  const { person, owner } = page;
  const t = await getTranslations('WriteTestimonial');
  const ownerId = owner.card.userId;
  const relation = await relationBetween(person.account.userId, ownerId);
  const allowed = relation.relation === Relation.RELATION_FRIEND;

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame
        title={t('title')}
        heading="h1"
        large
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt;{' '}
            <a href={profileLink(ownerId)}>{fullName(owner.card)}</a> &gt; {t('title')}
          </>
        }
      >
        {allowed ? (
          <WriteForm
            ownerId={ownerId}
            ownerFirstName={owner.card.firstName}
            back={testimonialsLink(ownerId)}
          />
        ) : (
          <p className={styles.empty}>{t('onlyFriends', { name: owner.card.firstName })}</p>
        )}
      </Frame>
    </PageLayout>
  );
}
