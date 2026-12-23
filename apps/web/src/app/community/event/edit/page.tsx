import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { EventForm } from '../../../../communities/event-form.tsx';
import { eventOf } from '../../../../communities/event-view.ts';
import { eventLink, eventsLink } from '../../../../communities/links.ts';
import { SectionPage } from '../../section-page.tsx';

type EditEventPageProps = { searchParams: Promise<{ eid?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('CommunityEvents'))('edit') };
}

/** Its creator changing an event: nobody else may. */
export default async function EditEventPage({ searchParams }: EditEventPageProps) {
  const { found } = await eventOf((await searchParams).eid);
  if (!found?.mayEdit) notFound();
  const { event, view } = found;
  const t = await getTranslations('CommunityEvents');
  return (
    <SectionPage
      view={view}
      title={t('edit')}
      steps={
        <>
          <a href={eventsLink(event.communityId)}>{t('title')}</a> &gt;{' '}
          <a href={eventLink(event.id)}>{event.title}</a> &gt; {t('edit')}
        </>
      }
    >
      <EventForm communityId={event.communityId} event={event} cancel={eventLink(event.id)} />
    </SectionPage>
  );
}
