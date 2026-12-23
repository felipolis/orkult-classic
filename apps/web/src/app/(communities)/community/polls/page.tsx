import { PER_PAGE } from '@orkult/contracts/community-rules';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageNav, pageOf } from '@/components/page-nav.tsx';
import { communityView, isMember } from '@/features/communities/community.ts';
import styles from '@/features/communities/community-lists.module.css';
import { CommunityNote } from '@/features/communities/community-note.tsx';
import { ContentDenied } from '@/features/communities/content-denied.tsx';
import { newPollLink, pollsLink } from '@/features/communities/links.ts';
import { PollList } from '@/features/communities/polls/poll-list.tsx';
import { ReportSelected } from '@/features/communities/report-spam.tsx';
import { SectionPage } from '@/features/communities/section-page.tsx';
import { communities } from '@/server/communities.ts';

type PollsPageProps = { searchParams: Promise<{ cmm?: string; page?: string; note?: string }> };

export async function generateMetadata({ searchParams }: PollsPageProps): Promise<Metadata> {
  const view = await communityView((await searchParams).cmm);
  const t = await getTranslations('Polls');
  return { title: view ? `${view.community.name} - ${t('title')}` : t('title') };
}

/** "enquetes" (abr/2007): every poll of the community, the newest first. */
export default async function PollsPage({ searchParams }: PollsPageProps) {
  const params = await searchParams;
  const view = await communityView(params.cmm);
  if (!view) notFound();
  const t = await getTranslations('Polls');
  const { community } = view;
  const number = pageOf(params.page);
  const { outcome } = await communities().listPolls({
    communityId: community.id,
    viewerId: view.person.account.userId,
    page: number,
    limit: PER_PAGE,
  });
  const create =
    outcome?.$case === 'polls' && isMember(view.standing)
      ? { href: newPollLink(community.id), label: t('create') }
      : undefined;

  return (
    <SectionPage view={view} title={t('title')} create={create}>
      <CommunityNote note={params.note} />
      {outcome?.$case !== 'polls' ? (
        <ContentDenied denial={outcome?.value} />
      ) : (
        <>
          <PageNav
            page={number}
            total={outcome.value.total}
            link={(to) => pollsLink(community.id, to)}
          />
          {outcome.value.polls.length === 0 ? (
            <p className={styles.empty}>{t('none')}</p>
          ) : (
            <>
              <PollList polls={outcome.value.polls} selectable />
              <ReportSelected kind="poll" communityId={community.id} />
            </>
          )}
        </>
      )}
    </SectionPage>
  );
}
