import { Frame, SmallButtonLink } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import type { CommunityView } from '../../communities/community.ts';
import { CommunityColumn } from '../../communities/community-column.tsx';
import { communityLink } from '../../communities/links.ts';
import { PageLayout } from '../../page/page-layout.tsx';
import styles from './community-lists.module.css';

type SectionPageProps = {
  view: CommunityView;
  title: string;
  /** The page's own step in the trail, after the community's name; the title when there is none. */
  steps?: ReactNode;
  /** "criar enquete" and the like, for members. */
  create?: { href: string; label: string };
  children: ReactNode;
  /** The boxes under it. */
  after?: ReactNode;
};

/** A page of a community's section: its column, one box, "Início > Comunidade > Enquetes". */
export async function SectionPage(props: SectionPageProps) {
  const { view, title, steps, create, children, after } = props;
  const t = await getTranslations('Community');
  const { community } = view;
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={communityLink(community.id)}>{community.name}</a> &gt; {steps ?? title}
    </>
  );
  return (
    <PageLayout signedInAs={view.person.account} side={<CommunityColumn view={view} />}>
      <Frame title={title} heading="h1" trail={trail}>
        {create && (
          <p className={styles.top}>
            <SmallButtonLink href={create.href}>{create.label}</SmallButtonLink>
          </p>
        )}
        {children}
      </Frame>
      {after}
    </PageLayout>
  );
}
