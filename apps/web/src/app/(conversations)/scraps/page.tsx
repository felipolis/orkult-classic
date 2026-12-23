import { DEFAULT_SCRAP_PAGE_SIZE, SCRAP_PAGE_SIZES } from '@orkult/contracts/scrap-rules';
import type { ListScrapsRequest } from '@orkult/contracts/scraps';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { SelectAll } from '@/components/select-all.tsx';
import { StepNav } from '@/components/step-nav.tsx';
import { onLineAmong } from '@/features/chat/presence.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { scrapsLink } from '@/features/scraps/links.ts';
import { LiveScraps } from '@/features/scraps/live-scraps.tsx';
import { PageSize } from '@/features/scraps/page-size.tsx';
import { ScrapForm } from '@/features/scraps/scrap-form.tsx';
import { ScrapItem } from '@/features/scraps/scrap-item.tsx';
import { viewsOf } from '@/features/scraps/scrap-view.ts';
import { DELETE_FORM, DeleteForm, DeleteSelected } from '@/features/scraps/selecting.tsx';
import { settingsLink } from '@/features/settings/links.ts';
import { REACH, reachNamed } from '@/features/settings/reach.ts';
import { spamLink } from '@/features/spam/links.ts';
import { unlessInvalid } from '@/server/connect.ts';
import { scraps } from '@/server/scraps.ts';
import styles from './scraps.module.css';

type ScrapsSearch = {
  uid?: string;
  size?: string;
  older?: string;
  newer?: string;
  last?: string;
  /** How many scraps "denunciar spam" just took away. */
  spam?: string;
};
type ScrapsPageProps = { searchParams: Promise<ScrapsSearch> };

export async function generateMetadata({ searchParams }: ScrapsPageProps): Promise<Metadata> {
  const t = await getTranslations('Scraps');
  const page = await pageOwner((await searchParams).uid);
  return {
    title: page?.own === false ? t('theirs', { name: fullName(page.owner.card) }) : t('mine'),
  };
}

/** A scrapbook: the box to write in, and the scraps, newest first, a page at a time. */
export default async function ScrapsPage({ searchParams }: ScrapsPageProps) {
  const params = await searchParams;
  const page = await pageOwner(params.uid);
  if (!page) notFound();
  const { person, owner, own } = page;
  const t = await getTranslations('Scraps');
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const size = SCRAP_PAGE_SIZES.find((each) => String(each) === params.size);
  const pageSize = size ?? DEFAULT_SCRAP_PAGE_SIZE;

  const [list, relation, privacy] = await Promise.all([
    // A scrap id that cannot be one, typed into the address: the page does not exist.
    unlessInvalid(
      scraps().listScraps({ viewerId, ownerId, pageSize, page: pageOf(params) }),
      undefined,
    ),
    own ? undefined : relationBetween(viewerId, ownerId),
    own ? scraps().getPrivacy({ userId: ownerId }) : undefined,
  ]);
  if (!list) notFound();
  const views = await viewsOf(list.scraps, viewerId);
  // On one's own page, a friend on line can be answered with a chat.
  const onLine = own
    ? await onLineAmong([...new Set(views.map(({ author }) => author.userId))])
    : new Set<string>();
  const title = own ? t('mine') : t('theirs', { name: fullName(owner.card) });
  const link = (to: Record<string, string>) =>
    scrapsLink(own ? undefined : ownerId, { ...(size ? { size: String(size) } : {}), ...to });
  const first = views[0]?.id;
  const last = views.at(-1)?.id;
  const pager = list.total > 0 && (
    <StepNav
      label={t('pages')}
      steps={[
        { text: t('first'), to: list.hasNewer && link({}) },
        {
          text: `< ${t('previous')}`,
          to: list.hasNewer && first !== undefined && link({ newer: first }),
        },
        {
          text: `${t('next')} >`,
          to: list.hasOlder && last !== undefined && link({ older: last }),
        },
        { text: t('last'), to: list.hasOlder && link({ last: '1' }) },
      ]}
    />
  );

  return (
    <PageLayout
      signedInAs={person.account}
      tab={own ? 'scraps' : undefined}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      {list.mayWrite && (
        <Frame>
          <ScrapForm ownerId={ownerId} ownerFirstName={owner.card.firstName} />
        </Frame>
      )}
      <Frame
        title={
          <>
            {title} (<LiveScraps total={list.total} listening={own} />)
          </>
        }
        heading="h1"
        large
        tools={
          privacy && (
            <span className={styles.writers}>
              {t(`writers.${reachNamed(REACH, privacy.privacy?.writers, 'everyone')}`)} -{' '}
              <a href={settingsLink('privacy')}>{t('changeSettings')}</a>
            </span>
          )
        }
        trail={
          <>
            <a href="/home">{t('home')}</a> &gt;{' '}
            {own ? (
              t('mine')
            ) : (
              <>
                <a href={profileLink(ownerId)}>{fullName(owner.card)}</a> &gt; {t('scrapbook')}
              </>
            )}
          </>
        }
      >
        <DeleteForm ownerId={ownerId} />
        {own && params.spam !== undefined && (
          <p className={styles.notice} role="status">
            {t('spamReported', { count: Number(params.spam) || 0 })}{' '}
            <a href={spamLink()}>{t('spamFolder')}</a>
          </p>
        )}
        <div className={styles.toolbar}>
          {own && list.total > 0 ? <DeleteSelected /> : <span />}
          {!list.closed && <PageSize current={pageSize} />}
        </div>
        {list.total > 0 && !list.closed && (
          <div className={styles.toolbar}>
            {own ? <SelectAll form={DELETE_FORM} /> : <span />}
            {pager}
          </div>
        )}
        {views.length === 0 ? (
          <p className={styles.empty}>
            {t(own ? 'noneMine' : list.closed ? 'closed' : 'noneTheirs', {
              name: owner.card.firstName,
            })}
          </p>
        ) : (
          <ul className={styles.list}>
            {views.map((scrap) => (
              <ScrapItem
                key={scrap.id}
                scrap={scrap}
                viewerId={viewerId}
                own={own}
                chats={onLine.has(scrap.author.userId)}
              />
            ))}
          </ul>
        )}
        {(views.length > 0 || own) && (
          <div className={styles.bottom}>
            {own ? <a href={spamLink()}>{t('spamFolder')}</a> : <span />}
            {views.length > 0 && pager}
          </div>
        )}
      </Frame>
    </PageLayout>
  );
}

/** Which page of scraps the address asks for; the newest when it asks for none. */
function pageOf({ older, newer, last }: ScrapsSearch): ListScrapsRequest['page'] {
  if (older) return { $case: 'olderThan', value: older };
  if (newer) return { $case: 'newerThan', value: newer };
  if (last) return { $case: 'oldest', value: true };
  return { $case: 'newest', value: true };
}
