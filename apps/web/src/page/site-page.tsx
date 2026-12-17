import type { ReactNode } from 'react';
import { getAccount } from '../account/session.ts';
import { PageLayout } from './page-layout.tsx';

type SitePageProps = { title: ReactNode; children: ReactNode };

/** A castro page for anyone: its blue bar says who is signed in. */
export async function SitePage(props: SitePageProps) {
  return <PageLayout {...props} signedInAs={(await getAccount())?.email} />;
}
