import { PER_PAGE } from '@orkult/contracts/community-rules';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { communityView, isMember } from '../../../communities/community.ts';
import { CommunityNote } from '../../../communities/community-note.tsx';
import { ContentDenied } from '../../../communities/content-denied.tsx';
import { newPollLink, pollsLink } from '../../../communities/links.ts';
import { PollList } from '../../../communities/poll-list.tsx';
import { ReportSelected } from '../../../communities/report-spam.tsx';
import { PageNav, pageOf } from '../../../page/page-nav.tsx';
import { communities } from '../../../server/communities.ts';
import styles from '../community-lists.module.css';
import { SectionPage } from '../section-page.tsx';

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
