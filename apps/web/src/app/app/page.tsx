import { type GetAppResponse, View } from '@orkult/contracts/apps';
import { Frame, LinkButton } from '@orkult/ui';
import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { removeApp } from '../../apps/actions.ts';
import { AppFrame } from '../../apps/app-frame.tsx';
import trashIcon from '../../apps/icons/trash.png';
import { appInfoLink, myAppsLink } from '../../apps/links.ts';
import { PageLayout } from '../../page/page-layout.tsx';
import wrenchIcon from '../../people/icons/wrench.png';
import { fullName, profileLink } from '../../people/names.ts';
import { pageOwner } from '../../people/owner.ts';
import { relationBetween } from '../../people/person.ts';
import { PersonColumn } from '../../people/person-column.tsx';
import { apps } from '../../server/apps.ts';
import { unlessInvalid } from '../../server/connect.ts';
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
          <a href={myAppsLink} title={t('settings')}>
            <Image src={wrenchIcon} width={16} height={16} alt={t('settings')} />
          </a>
          <form action={removeApp}>
            <input type="hidden" name="id" value={card.appId} />
            <input type="hidden" name="back" value="mine" />
            <LinkButton title={t('remove')}>
              <Image src={trashIcon} width={16} height={16} alt={t('remove')} />
            </LinkButton>
          </form>
        </span>
      )}
    </span>
  );

  return (
    <PageLayout
      signedInAs={person.account.email}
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
