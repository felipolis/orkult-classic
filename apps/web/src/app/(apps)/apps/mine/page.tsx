import { OPEN_ON_PROFILE } from '@orkult/contracts/app-rules';
import { Frame, LinkButton, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageLayout } from '@/components/page-layout.tsx';
import { moveApp, removeApp, setAppSettings } from '@/features/apps/actions.ts';
import { addedApps } from '@/features/apps/added.ts';
import { AppLogo } from '@/features/apps/app-logo.tsx';
import { AppsNote } from '@/features/apps/apps-note.tsx';
import { canvasLink, directoryLink } from '@/features/apps/links.ts';
import { fullName, profileLink } from '@/features/people/names.ts';
import { requirePerson } from '@/features/people/person.ts';
import { PersonColumn } from '@/features/people/person-column.tsx';
import styles from './my-apps.module.css';

type MyAppsPageProps = { searchParams: Promise<{ note?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('MyApps'))('title') };
}

/**
 * "meus aplicativos" (DG oct/2008): one's apps in order, moved with arrows; whether each shows on
 * the profile and posts to friends' updates; and "remover". The first three open on the profile.
 */
export default async function MyAppsPage({ searchParams }: MyAppsPageProps) {
  const { note } = await searchParams;
  const person = await requirePerson();
  const userId = person.account.userId;
  const t = await getTranslations('MyApps');
  const added = (await addedApps(userId, userId)) ?? [];
  const rows = added.flatMap(({ card, addition }) =>
    card && addition ? [{ card, addition }] : [],
  );
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={profileLink(userId)}>{fullName(person.profile.card)}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={person.account} side={<PersonColumn owner={person.profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        <AppsNote note={note} />
        <p className={styles.intro}>
          {t('intro', { open: OPEN_ON_PROFILE })} <a href={directoryLink()}>{t('more')}</a>
        </p>
        {rows.length === 0 ? (
          <p className={styles.none}>{t('none')}</p>
        ) : (
          <ol className={styles.list}>
            {rows.map(({ card, addition }, index) => (
              <li key={card.appId}>
                <div className={styles.arrows}>
                  <Move appId={card.appId} to="up" label={t('up')} hidden={index === 0} />
                  <Move
                    appId={card.appId}
                    to="down"
                    label={t('down')}
                    hidden={index === rows.length - 1}
                  />
                </div>
                <AppLogo url={card.thumbnailUrl} small />
                <div className={styles.about}>
                  <a className={styles.name} href={canvasLink(card.appId)}>
                    {card.title}
                  </a>
                  <form className={styles.settings} action={setAppSettings}>
                    <input type="hidden" name="id" value={card.appId} />
                    <label>
                      <input type="checkbox" name="onProfile" defaultChecked={addition.onProfile} />{' '}
                      {t('onProfile')}
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="postsUpdates"
                        defaultChecked={addition.postsUpdates}
                      />{' '}
                      {t('postsUpdates')}
                    </label>
                    <SmallButton>{t('save')}</SmallButton>
                  </form>
                </div>
                <form action={removeApp}>
                  <input type="hidden" name="id" value={card.appId} />
                  <LinkButton>{t('remove')}</LinkButton>
                </form>
              </li>
            ))}
          </ol>
        )}
      </Frame>
    </PageLayout>
  );
}

type MoveProps = { appId: string; to: 'up' | 'down'; label: string; hidden: boolean };

/** An arrow of the list; the first has none up and the last none down, keeping their place. */
function Move({ appId, to, label, hidden }: MoveProps) {
  if (hidden) return <span className={styles.arrow} />;
  return (
    <form action={moveApp}>
      <input type="hidden" name="id" value={appId} />
      <input type="hidden" name="to" value={to} />
      <button type="submit" className={styles.arrow} title={label} aria-label={label}>
        {to === 'up' ? '▲' : '▼'}
      </button>
    </form>
  );
}
