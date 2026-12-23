import { type GetAppResponse, View } from '@orkult/contracts/apps';
import { Frame } from '@orkult/ui';
import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { AppTools } from '@/features/apps/app-tools.tsx';
import { AppFrame } from '@/features/apps/frame/app-frame.tsx';
import { appInfoLink } from '@/features/apps/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { pageOwner } from '@/features/people/owner.ts';
import { relationBetween } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import { apps } from '@/server/apps.ts';
import { unlessInvalid } from '@/server/connect.ts';
import styles from './canvas.module.css';

type CanvasPageProps = { searchParams: Promise<{ id?: string; uid?: string }> };

const NOTHING: GetAppResponse = { reviews: [], refusal: '' };

async function cardOf(viewerId: string, appId: string | undefined): Promise<GetAppResponse> {
  if (!appId) return NOTHING;
  return unlessInvalid(apps().getApp({ viewerId, appId }), NOTHING);
}

export async function generateMetadata({ searchParams }: CanvasPageProps): Promise<Metadata> {
  const { id, uid } = await searchParams;
  const page = await pageOwner(uid);
  const found = page && (await cardOf(page.person.account.userId, id));
  return { title: found?.card?.title ?? (await getTranslations('NotFound'))('title') };
}

/**
 * An app on the whole page (oct/2008): its name large, "Início > Nome > App", the wrench and the
 * trash at the top right of one's own, and the app below across both columns.
 */
export default async function CanvasPage({ searchParams }: CanvasPageProps) {
  const { id, uid } = await searchParams;
  const page = await pageOwner(uid);
  if (!page || !id) notFound();
  const { person, owner, own } = page;
  const viewerId = person.account.userId;
  const ownerId = owner.card.userId;
  const [{ card, addition }, { opened }, relation] = await Promise.all([
    cardOf(viewerId, id),
    unlessInvalid(apps().openApp({ viewerId, ownerId, appId: id, view: View.VIEW_CANVAS }), {
      opened: undefined,
    }),
    own ? undefined : relationBetween(viewerId, ownerId),
  ]);
  if (!card) notFound();
  // One's own app not added yet is added first, on its page; another's that cannot open is not there.
  if (!opened) {
    if (own && !addition) redirect(appInfoLink(card.appId));
    notFound();
  }
  const t = await getTranslations('Canvas');
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt; <a href={profileLink(ownerId)}>{fullName(owner.card)}</a>{' '}
      &gt; {card.title}
    </>
  );
  const title = (
    <span className={styles.title}>
      {card.title}
      {own && (
        <span className={styles.tools}>
          <AppTools appId={card.appId} back="mine" />
        </span>
      )}
    </span>
  );

  return (
    <PageLayout
      signedInAs={person.account}
      side={<PersonColumn owner={owner} relation={relation} />}
    >
      <Frame title={title} heading="h1" large trail={trail}>
        <AppFrame
          opened={opened}
          ownerId={ownerId}
          appId={card.appId}
          view="canvas"
          title={card.title}
        />
      </Frame>
    </PageLayout>
  );
}
