import type { Account } from '@orkult/contracts/accounts';
import { ContentDenial } from '@orkult/contracts/communities';
import { Frame } from '@orkult/ui';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import styles from './content-denied.module.css';

/** Why a section shows nothing: for members only, or turned off by the owner. */
export async function ContentDenied({ denial }: { denial: ContentDenial | undefined }) {
  const t = await getTranslations('ContentDenied');
  const reason =
    denial === ContentDenial.CONTENT_DENIAL_SECTION_OFF
      ? 'sectionOff'
      : denial === ContentDenial.CONTENT_DENIAL_NOT_MEMBER
        ? 'membersOnly'
        : 'gone';
  return <p className={styles.denied}>{t(reason)}</p>;
}

type DeniedPageProps = { signedInAs: Account; title: string; denial: ContentDenial };

/** A page of a section the viewer may not read, such as a topic or a poll, with only the reason. */
export function DeniedPage({ signedInAs, title, denial }: DeniedPageProps) {
  return (
    <PageLayout signedInAs={signedInAs}>
      <Frame title={title} heading="h1">
        <ContentDenied denial={denial} />
      </Frame>
    </PageLayout>
  );
}
