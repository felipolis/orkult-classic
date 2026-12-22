import type { CallError, Group } from '@orkult/app-sdk';
import {
  ACTIVITIES_PER_DAY,
  APP_MESSAGES_PER_DAY,
  APPS_PER_DEVELOPER,
  MAX_ACTIVITY_TITLE,
  MAX_APP_DATA_BYTES,
  MAX_APP_DATA_KEY,
  MAX_APP_DATA_KEYS,
  MAX_APP_DESCRIPTION,
  MAX_APP_TITLE,
  TOKEN_HOURS,
} from '@orkult/contracts/app-rules';
import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { getAccount } from '../../../../account/session.ts';
import { FRAME_HEIGHTS } from '../../../../apps/frame-heights.ts';
import {
  SAMPLE_ERRORS,
  SAMPLE_SCRIPT,
  sampleCard,
  samplePage,
  sampleServer,
} from '../../../../apps/guide-samples.ts';
import { developersLink } from '../../../../apps/links.ts';
import { SitePage } from '../../../../page/site-page.tsx';
import { TextNotice, TextSection } from '../../../../page/text-section.tsx';
import { readSettings } from '../../../../server/settings.ts';
import styles from './guide.module.css';

const PARTS = ['start', 'views', 'calls', 'errors', 'limits', 'server', 'sending'] as const;

const GROUPS: readonly Group[] = ['viewer', 'owner', 'viewerFriends', 'ownerFriends'];

/** Each call as one writes it, and the message that says what it does. */
const CALLS = {
  people: 'people(group)',
  getData: 'getData(group, keys?)',
  setData: 'setData(key, value)',
  postActivity: 'postActivity(title)',
  sendMessage: 'sendMessage({ recipientIds, title, body })',
  toCanvas: "navigateTo({ to: 'canvas' })",
  toProfile: "navigateTo({ to: 'profile', userId })",
  adjustHeight: 'adjustHeight(height?)',
  token: 'token',
} as const;

/** Every reason of the kit, so a new one is not left out of the manual. */
const ERRORS = Object.keys({
  notAdded: true,
  tooBig: true,
  notOwner: true,
  turnedOff: true,
  notApproved: true,
  notFriends: true,
  tooMany: true,
  wait: true,
  expired: true,
  invalid: true,
  unavailable: true,
} satisfies Record<CallError, true>) as CallError[];

const LIMITS = ['data', 'keys', 'activities', 'messages', 'heights', 'card', 'apps'] as const;

/** The REST API of Apps, for an app's own server. */
const ROUTES = {
  app: 'GET /app',
  people: 'GET /people/{@viewer|@owner}/{@self|@friends}',
  data: 'GET /appdata/{@viewer|@owner}/{@self|@friends}?fields=a,b',
  setData: 'POST /appdata/@viewer/@self {"key", "value"}',
  activity: 'POST /activities/@viewer/@self {"title"}',
} as const;

const CHECKS = ['https', 'framed', 'onePage', 'modals', 'text', 'password'] as const;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('AppGuide'))('title') };
}

/**
 * The manual of "desenvolvedores", for anyone: how to write an app, what it may ask of Orkult
 * and within which limits. The numbers come from the rules themselves, and the samples carry
 * the reader's own code when they are signed in.
 */
export default async function AppGuidePage() {
  const t = await getTranslations('AppGuide');
  const account = await getAccount();
  const site = new URL(readSettings().SITE_URL).origin;
  const names = {
    title: t('sample.title'),
    author: t('sample.author'),
    description: t('sample.description'),
    developerId: account?.userId ?? t('sample.developerId'),
  };
  const limits = {
    kilobytes: MAX_APP_DATA_BYTES / 1024,
    keys: MAX_APP_DATA_KEYS,
    keyLength: MAX_APP_DATA_KEY,
    activities: ACTIVITIES_PER_DAY,
    activityLength: MAX_ACTIVITY_TITLE,
    messages: APP_MESSAGES_PER_DAY,
    canvas: FRAME_HEIGHTS.canvas.most,
    profile: FRAME_HEIGHTS.profile.most,
    title: MAX_APP_TITLE,
    description: MAX_APP_DESCRIPTION,
    apps: APPS_PER_DEVELOPER,
    hours: TOKEN_HOURS,
    site,
  };
  const tags = {
    c: (words: ReactNode) => <code>{words}</code>,
    b: (words: ReactNode) => <b>{words}</b>,
    developers: (words: ReactNode) => <a href={developersLink()}>{words}</a>,
    kit: (words: ReactNode) => (
      <a href="/kit/orkult.js" download>
        {words}
      </a>
    ),
    types: (words: ReactNode) => (
      <a href="/kit/orkult.d.ts" download>
        {words}
      </a>
    ),
  };

  return (
    <SitePage title={t('title')}>
      <p>{t('intro')}</p>
      <ul className={styles.contents}>
        {PARTS.map((part) => (
          <li key={part}>
            <a href={`#${part}`}>{t(`${part}.title`)}</a>
          </li>
        ))}
      </ul>

      <TextSection id="start" title={t('start.title')}>
        <p>{t.rich('start.kit', tags)}</p>
        <p>{t.rich('start.files', tags)}</p>
        <Sample name="card.xml" code={sampleCard(names)} />
        <p>{t.rich(account ? 'start.yourCode' : 'start.someCode', tags)}</p>
        <Sample name="canvas.html" code={samplePage(names)} />
        <Sample name="app.js" code={SAMPLE_SCRIPT} />
        <p>{t.rich('start.logo', tags)}</p>
        <p>{t.rich('start.send', tags)}</p>
      </TextSection>

      <TextSection id="views" title={t('views.title')}>
        <p>{t('views.two')}</p>
        <ul>
          <li>{t.rich('views.canvas', tags)}</li>
          <li>{t.rich('views.profile', tags)}</li>
        </ul>
        <p>{t.rich('views.people', tags)}</p>
        <Table
          rows={GROUPS.map((group) => [<code key={group}>'{group}'</code>, t(`groups.${group}`)])}
        />
      </TextSection>

      <TextSection id="calls" title={t('calls.title')}>
        <p>{t.rich('calls.intro', tags)}</p>
        <Table
          rows={(Object.keys(CALLS) as (keyof typeof CALLS)[]).map((call) => [
            <code key={call}>{CALLS[call]}</code>,
            t.rich(`calls.${call}`, tags),
          ])}
        />
        <TextNotice>
          <p>{t.rich('calls.never', tags)}</p>
        </TextNotice>
      </TextSection>

      <TextSection id="errors" title={t('errors.title')}>
        <p>{t.rich('errors.intro', tags)}</p>
        <Sample code={SAMPLE_ERRORS} />
        <Table
          rows={ERRORS.map((reason) => [<code key={reason}>{reason}</code>, t(`errors.${reason}`)])}
        />
      </TextSection>

      <TextSection id="limits" title={t('limits.title')}>
        <ul>
          {LIMITS.map((limit) => (
            <li key={limit}>{t(`limits.${limit}`, limits)}</li>
          ))}
        </ul>
      </TextSection>

      <TextSection id="server" title={t('server.title')}>
        <p>{t.rich('server.when', tags)}</p>
        <p>{t.rich('server.token', { ...tags, ...limits })}</p>
        <Sample code={sampleServer(`${site}/opensocial`)} />
        <p>{t.rich('server.check', tags)}</p>
        <Table
          rows={(Object.keys(ROUTES) as (keyof typeof ROUTES)[]).map((route) => [
            <code key={route}>{ROUTES[route]}</code>,
            t(`server.${route}`),
          ])}
        />
        <p>{t.rich('server.answers', tags)}</p>
      </TextSection>

      <TextSection id="sending" title={t('sending.title')}>
        <ul>
          {CHECKS.map((check) => (
            <li key={check}>{t.rich(`sending.${check}`, { ...tags, site })}</li>
          ))}
        </ul>
        <p>{t.rich('sending.staff', tags)}</p>
      </TextSection>
    </SitePage>
  );
}

/** A file to copy, under its name; without one, a piece of a file. */
function Sample({ name, code }: { name?: string; code: string }) {
  return (
    <figure className={styles.sample}>
      {name && <figcaption>{name}</figcaption>}
      {/* Reached by the keyboard, so a line wider than the page can be read without a mouse. */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls */}
      <pre tabIndex={0}>{code}</pre>
    </figure>
  );
}

/** What is written in code on the left, and what it means on the right. */
function Table({ rows }: { rows: [code: ReactNode, meaning: ReactNode][] }) {
  return (
    <table className={styles.table}>
      <tbody>
        {rows.map(([code, meaning], index) => (
          <tr key={index}>
            <th scope="row">{code}</th>
            <td>{meaning}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
