import { SectionMode } from '@orkult/contracts/communities';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { communityView, isMember } from '../../../../communities/community.ts';
import { pollsLink } from '../../../../communities/links.ts';
import { PollForm } from '../../../../communities/poll-form.tsx';
import { SectionPage } from '../../section-page.tsx';

type NewPollPageProps = { searchParams: Promise<{ cmm?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Polls'))('create') };
}

export default async function NewPollPage({ searchParams }: NewPollPageProps) {
  const view = await communityView((await searchParams).cmm);
  if (
    !view ||
    !isMember(view.standing) ||
    view.community.sections?.polls === SectionMode.SECTION_MODE_OFF
  ) {
    notFound();
  }
  const t = await getTranslations('Polls');
  const back = pollsLink(view.community.id);
  return (
    <SectionPage
      view={view}
      title={t('create')}
      steps={
        <>
          <a href={back}>{t('title')}</a> &gt; {t('create')}
        </>
      }
    >
      <PollForm communityId={view.community.id} cancel={back} />
    </SectionPage>
  );
}
