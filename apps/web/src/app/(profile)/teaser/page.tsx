import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { TeaserForm } from '@/features/crushes/teaser-form.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { profiles } from '@/server/profiles.ts';
import styles from './teaser.module.css';

type TeaserPageProps = { searchParams: Promise<{ uid?: string; sent?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Teaser'))('title') };
}

/** "enviar cantada": only to someone else who filled in the personal tab. */
export default async function TeaserPage({ searchParams }: TeaserPageProps) {
  const { uid, sent } = await searchParams;
  const page = await pageOwner(uid);
  if (!page || page.own) notFound();
  const { person, owner } = page;
  const t = await getTranslations('Teaser');
  const ownerId = owner.card.userId;
  const [relation, menu] = await Promise.all([
    relationBetween(person.account.userId, ownerId),
    profiles().getCrushMenu({ viewerId: person.account.userId, ownerId }),
  ]);
  const name = owner.card.firstName;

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
        {sent !== undefined ? (
          <p className={styles.message}>
            {t('sent', { name })} <a href={profileLink(ownerId)}>{t('backToProfile')}</a>
          </p>
        ) : menu.open ? (
          <TeaserForm ownerId={ownerId} ownerFirstName={name} back={profileLink(ownerId)} />
        ) : (
          <p className={styles.message}>{t('notOpen', { name })}</p>
        )}
      </Frame>
    </PageLayout>
  );
}
