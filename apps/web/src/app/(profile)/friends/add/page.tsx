import { Relation } from '@orkult/contracts/friends';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { RequestForm } from '@/features/friends/request-form.tsx';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('RequestForm');
  return { title: t('title') };
}

type AddFriendPageProps = { searchParams: Promise<{ uid?: string }> };

export default async function AddFriendPage({ searchParams }: AddFriendPageProps) {
  const { uid } = await searchParams;
  const page = uid ? await pageOwner(uid) : undefined;
  if (!page) notFound();
  const { person, owner, own } = page;
  if (own) redirect('/profile');
  const relation = await relationBetween(person.account.userId, owner.card.userId);
  // Already friends: there is nothing to ask.
  if (relation.relation === Relation.RELATION_FRIEND) redirect(profileLink(owner.card.userId));
  const t = await getTranslations('RequestForm');
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={profileLink(owner.card.userId)}>{fullName(owner.card)}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <RequestForm
          uid={owner.card.userId}
          firstName={owner.card.firstName}
          cancelHref={profileLink(owner.card.userId)}
          needsEmail={relation.needsEmail}
        />
      </Frame>
    </PageLayout>
  );
}
