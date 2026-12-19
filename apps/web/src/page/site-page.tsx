import type { ReactNode } from 'react';
import { getAccount } from '../account/session.ts';
import { PageLayout, TextFrame } from './page-layout.tsx';

type SitePageProps = { title: ReactNode; children: ReactNode };

/** A castro page of text for anyone: its blue bar says who is signed in. */
export async function SitePage({ title, children }: SitePageProps) {
  return (
    <PageLayout signedInAs={(await getAccount())?.email}>
      <TextFrame title={title}>{children}</TextFrame>
    </PageLayout>
  );
}
