import { SectionMode } from '@orkult/contracts/communities';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { communityView, isMember } from '@/features/communities/community.ts';
import { EventForm } from '@/features/communities/events/event-form.tsx';
import { eventsLink } from '@/features/communities/links.ts';
import { SectionPage } from '@/features/communities/section-page.tsx';

type NewEventPageProps = { searchParams: Promise<{ cmm?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('CommunityEvents'))('create') };
}

export default async function NewEventPage({ searchParams }: NewEventPageProps) {
  const view = await communityView((await searchParams).cmm);
  if (
    !view ||
    !isMember(view.standing) ||
    view.community.sections?.events === SectionMode.SECTION_MODE_OFF
  ) {
    notFound();
  }
  const t = await getTranslations('CommunityEvents');
  const back = eventsLink(view.community.id);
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
      <EventForm communityId={view.community.id} cancel={back} />
    </SectionPage>
  );
}
