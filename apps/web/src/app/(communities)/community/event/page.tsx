import { ContentDenial } from '@orkult/contracts/communities';
import { LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { DeniedPage } from '@/features/communities/content-denied.tsx';
import { deleteEvent } from '@/features/communities/events/actions.ts';
import { EventList } from '@/features/communities/events/event-list.tsx';
import { eventOf } from '@/features/communities/events/event-view.ts';
import { editEventLink, eventsLink } from '@/features/communities/links.ts';
import { ReportThis } from '@/features/communities/report-spam.tsx';
import { SectionPage } from '@/features/communities/section-page.tsx';

type EventPageProps = { searchParams: Promise<{ eid?: string; note?: string }> };

export async function generateMetadata({ searchParams }: EventPageProps): Promise<Metadata> {
  const { found } = await eventOf((await searchParams).eid);
  return { title: found?.event.title ?? (await getTranslations('CommunityEvents'))('title') };
}

/**
 * One event of a community (Help 82421, 2008): its creator changes it, the owner and moderators
 * only delete it, and anyone reports it as spam.
 */
export default async function EventPage({ searchParams }: EventPageProps) {
  const { eid, note } = await searchParams;
  const { found, denial, person } = await eventOf(eid);
  const t = await getTranslations('CommunityEvents');
  if (!found) {
    if (denial === undefined || denial === ContentDenial.CONTENT_DENIAL_NOT_FOUND) notFound();
    return <DeniedPage signedInAs={person.account} title={t('title')} denial={denial} />;
  }
  const { event, view, mayEdit, mayDelete } = found;

  return (
    <SectionPage
      view={view}
      title={event.title}
      steps={
        <>
          <a href={eventsLink(event.communityId)}>{t('title')}</a> &gt; {event.title}
        </>
      }
    >
      <CommunityNote note={note} />
      <EventList events={[event]} view={view} />
      <div className={styles.tools}>
        {mayEdit && <a href={editEventLink(event.id)}>{t('edit')}</a>}
        {mayDelete && (
          <form action={deleteEvent}>
            <input type="hidden" name="cmm" value={event.communityId} />
            <input type="hidden" name="event" value={event.id} />
            <LinkButton>{t('delete')}</LinkButton>
          </form>
        )}
        {event.authorId !== person.account.userId && (
          <ReportThis kind="event" communityId={event.communityId} id={event.id} />
        )}
      </div>
    </SectionPage>
  );
}
