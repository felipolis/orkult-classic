import { PER_PAGE } from '@orkult/contracts/community-rules';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { communityView, isMember } from '@/features/communities/community.ts';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { ContentDenied } from '@/features/communities/content-denied.tsx';
import { EventList } from '@/features/communities/events/event-list.tsx';
import { eventsLink, newEventLink } from '@/features/communities/links.ts';
import { ReportSelected } from '@/features/communities/report-spam.tsx';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { communities } from '@/server/communities.ts';

type EventsPageProps = { searchParams: Promise<{ cmm?: string; page?: string; note?: string }> };

export async function generateMetadata({ searchParams }: EventsPageProps): Promise<Metadata> {
  const view = await communityView((await searchParams).cmm);
  const t = await getTranslations('CommunityEvents');
  return { title: view ? `${view.community.name} - ${t('title')}` : t('title') };
}

/** "eventos" of a community (out/2007): those still to come first, the nearest first, then the past. */
export default async function EventsPage({ searchParams }: EventsPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view) notFound();
  const t = await getTranslations('CommunityEvents');
  const { community } = view;
  const number = pageOf(params.page);
  const { outcome } = await communities().listEvents({
    communityId: community.id,
    viewerId: view.person.account.userId,
    page: number,
    limit: PER_PAGE,
  });
  const create =
    outcome?.$case === 'events' && isMember(view.standing)
      ? { href: newEventLink(community.id), label: t('create') }
      : undefined;

  return (
    <SectionPage view={view} title={t('title')} create={create}>
      <CommunityNote note={params.note} />
      {outcome?.$case !== 'events' ? (
        <ContentDenied denial={outcome?.value} />
      ) : (
        <>
          <PageNav
            page={number}
            total={outcome.value.total}
            link={(to) => eventsLink(community.id, to)}
          />
          {outcome.value.events.length === 0 ? (
            <p className={styles.empty}>{t('none')}</p>
          ) : (
            <>
              <EventList events={outcome.value.events} view={view} selectable />
              <ReportSelected kind="event" communityId={community.id} />
            </>
          )}
        </>
      )}
    </SectionPage>
  );
}
