import { AppState, type DeveloperApp } from '@orkult/contracts/apps';
import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AppLogo } from '../../../apps/app-logo.tsx';
import { refreshApp, registerApp } from '../../../apps/developer-actions.ts';
import { appInfoLink, canvasLink, directoryLink } from '../../../apps/links.ts';
import noteStyles from '../../../communities/community-note.module.css';
import { PageLayout } from '../../../page/page-layout.tsx';
import { fullName, profileLink } from '../../../people/names.ts';
import { requirePerson } from '../../../people/person.ts';
import { PersonColumn } from '../../../people/person-column.tsx';
import { apps } from '../../../server/apps.ts';
import styles from './developers.module.css';

const NOTES = ['sent', 'refreshed'] as const;
const PROBLEMS = [
  'noCard',
  'unreachable',
  'invalid',
  'notOwner',
  'already',
  'tooMany',
  'takenDown',
] as const;
type Note = (typeof NOTES)[number] | (typeof PROBLEMS)[number];

type DevelopersPageProps = { searchParams: Promise<{ note?: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('Developers'))('title') };
}

/**
 * "desenvolvedores", in the place of the sandbox of 2008: the address of an app's card, and the
 * apps one sent with what the staff decided. Until it is approved, an app is its developer's
 * alone: they add it and try it, and it posts and sends nothing to anyone. The card names its
 * developer by their id, so only someone who can change it on its site sends it.
 */
export default async function DevelopersPage({ searchParams }: DevelopersPageProps) {
  const { note } = await searchParams;
  const person = await requirePerson();
  const userId = person.account.userId;
  const t = await getTranslations('Developers');
  const { apps: sent } = await apps().developerApps({ developerId: userId });
  const problem = (PROBLEMS as readonly string[]).includes(note ?? '');
  const shown = problem || (NOTES as readonly string[]).includes(note ?? '');
  const trail = (
    <>
      <a href="/home">{t('home')}</a> &gt;{' '}
      <a href={profileLink(userId)}>{fullName(person.profile.card)}</a> &gt;{' '}
      <a href={directoryLink()}>{t('directory')}</a> &gt; {t('title')}
    </>
  );

  return (
    <PageLayout signedInAs={person.account.email} side={<PersonColumn owner={person.profile} />}>
      <Frame title={t('title')} heading="h1" large trail={trail}>
        {shown && (
          <p role="status" className={problem ? noteStyles.problem : noteStyles.note}>
            {t(`notes.${note as Note}`)}
          </p>
        )}
        <div className={styles.how}>
          <p>{t('how.lives')}</p>
          <p>{t('how.alone')}</p>
          <p>{t('how.staff')}</p>
        </div>
        <div className={styles.proof}>
          <p>{t('proof')}</p>
          <code>{proofOf(userId)}</code>
        </div>
        <form action={registerApp} className={styles.send}>
          <label htmlFor="card">{t('card')}</label>
          <input
            id="card"
            name="card"
            type="url"
            required
            maxLength={2000}
            placeholder="https://"
            aria-describedby="card-hint"
          />
          <SmallButton>{t('send')}</SmallButton>
          <p id="card-hint" className={styles.hint}>
            {t('cardHint')}
          </p>
        </form>
      </Frame>
      <Frame title={t('sentTitle', { count: sent.length })}>
        {sent.length === 0 ? (
          <p className={styles.none}>{t('none')}</p>
        ) : (
          <ul className={styles.list}>
            {sent.map((app) => (
              <SentApp key={app.card?.appId} app={app} />
            ))}
          </ul>
        )}
      </Frame>
    </PageLayout>
  );
}

/** The line a card carries in its ModulePrefs to name this developer. */
function proofOf(userId: string): string {
  return `<Optional feature="orkult.developer"><Param name="id">${userId}</Param></Optional>`;
}

/** One app sent: its picture, where it stands with the staff, and its card read again. */
async function SentApp({ app: { card, cardUrl, refusal } }: { app: DeveloperApp }) {
  const t = await getTranslations('Developers');
  if (!card) return null;
  const takenDown = card.state === AppState.APP_STATE_TAKEN_DOWN;
  const state =
    card.state === AppState.APP_STATE_APPROVED
      ? 'approved'
      : card.state === AppState.APP_STATE_REFUSED
        ? 'refused'
        : takenDown
          ? 'takenDown'
          : 'pending';
  return (
    <li>
      <AppLogo url={card.thumbnailUrl} small />
      <div className={styles.about}>
        {takenDown ? (
          <span className={styles.title}>{card.title}</span>
        ) : (
          <a className={styles.title} href={appInfoLink(card.appId)}>
            {card.title}
          </a>
        )}
        <span className={`${styles.state} ${styles[state]}`}>{t(`states.${state}`)}</span>
        {state === 'refused' && refusal && (
          <span className={styles.refusal}>{t('refusal', { reason: refusal })}</span>
        )}
        <span className={styles.url}>{cardUrl}</span>
      </div>
      {!takenDown && (
        <div className={styles.actions}>
          <a href={canvasLink(card.appId)}>{t('try')}</a>
          <form action={refreshApp}>
            <input type="hidden" name="id" value={card.appId} />
            <SmallButton>{t('refresh')}</SmallButton>
          </form>
        </div>
      )}
    </li>
  );
}
