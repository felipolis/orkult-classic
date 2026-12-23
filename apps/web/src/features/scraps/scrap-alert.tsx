'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { settingsLink } from '@/features/settings/links.ts';
import { listenLive } from '@/lib/live-connection.ts';
import type { LatestScrap } from './latest-scrap.ts';
import { scrapsLink } from './links.ts';
import styles from './scrap-alert.module.css';

/** Notices close together become one new look. */
const GATHER_MS = 300;
/** Left alone, it folds itself away after this. */
const MINIMIZE_AFTER_MS = 20_000;

/** What this browser remembers for an account: the moments of two scraps. */
type Remembered = {
  /** The newest scrap already seen or closed: only newer ones are told, and it never goes back. */
  seen: number;
  /** The scrap whose alert was folded: it stays folded on the next page. */
  folded: number;
};

/**
 * "scrap alerts" (28 November 2007): on any page, a small window at the bottom right tells of a
 * new scrap, with the start of it. It folds by itself; a click on it opens the sender's
 * scrapbook, to answer there; the X closes it until the next scrap.
 */
export function ScrapAlert({ userId: owner }: { userId: string }) {
  const t = useTranslations('ScrapAlert');
  const [scrap, setScrap] = useState<LatestScrap | null>(null);
  const [folded, setFolded] = useState(false);
  // One's own scrapbook shows the scrap itself.
  const path = usePathname();
  const uid = useSearchParams().get('uid');
  const reading = path === '/scraps' && !uid;

  useEffect(() => {
    let stopped = false;
    let gathering: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      const latest = await askLatest();
      if (stopped || latest === undefined) return;
      const known = remembered(owner);
      // The first time on this browser, what is already there is not news.
      if (!known || reading) {
        remember(owner, { seen: Math.max(known?.seen ?? 0, latest?.sentAt ?? 0), folded: 0 });
        setScrap(null);
        return;
      }
      setScrap(latest && latest.sentAt > known.seen ? latest : null);
      setFolded(latest?.sentAt === known.folded);
    };
    const lookSoon = () => {
      clearTimeout(gathering);
      gathering = setTimeout(look, GATHER_MS);
    };
    // Closed on another tab: closed here too.
    const changed = ({ key }: StorageEvent) => {
      if (key === keyOf(owner)) lookSoon();
    };
    void look();
    addEventListener('storage', changed);
    const stopListening = listenLive((event) => {
      if (event.kind === 'reset' || event.notice.changed === 'scraps') lookSoon();
    });
    return () => {
      stopped = true;
      clearTimeout(gathering);
      removeEventListener('storage', changed);
      stopListening();
    };
  }, [owner, reading]);

  const sentAt = scrap?.sentAt;
  useEffect(() => {
    if (sentAt === undefined || folded) return;
    const folding = setTimeout(() => {
      remember(owner, { seen: remembered(owner)?.seen ?? 0, folded: sentAt });
      setFolded(true);
    }, MINIMIZE_AFTER_MS);
    return () => clearTimeout(folding);
  }, [owner, sentAt, folded]);

  if (!scrap) return null;

  const seen = () => remember(owner, { seen: scrap.sentAt, folded: 0 });
  const title = t('title', { name: scrap.author });
  return (
    <section className={styles.alert} aria-label={t('label')} role="status">
      <header className={styles.title}>
        {folded ? (
          <button type="button" className={styles.unfold} onClick={() => setFolded(false)}>
            {title}
          </button>
        ) : (
          <span>{title}</span>
        )}
        <button
          type="button"
          className={styles.close}
          aria-label={t('close')}
          onClick={() => {
            seen();
            setScrap(null);
          }}
        >
          <span aria-hidden>×</span>
        </button>
      </header>
      {!folded && (
        <>
          <a className={styles.text} href={scrapsLink(scrap.authorId)} onClick={seen}>
            {textOf(scrap.html) || t('noWords')}
          </a>
          <footer className={styles.footer}>
            <a href={scrapsLink()} onClick={seen}>
              {t('mine')}
            </a>
            <a href={settingsLink('notifications')}>{t('settings')}</a>
          </footer>
        </>
      )}
    </section>
  );
}

/** Null when there is none; undefined when the site could not say, or the alerts are off. */
async function askLatest(): Promise<LatestScrap | null | undefined> {
  try {
    const response = await fetch('/api/scraps/latest', { cache: 'no-store' });
    if (!response.ok) return undefined;
    return ((await response.json()) as { scrap?: LatestScrap | null }).scrap;
  } catch {
    return undefined;
  }
}

/** The words alone. A parsed document that is never shown loads nothing and runs nothing. */
function textOf(html: string): string {
  const spaced = html.replace(/<br\s*\/?>/g, ' ');
  return new DOMParser().parseFromString(spaced, 'text/html').body.textContent.trim();
}

const keyOf = (owner: string) => `orkult:scrap-alert:${owner}`;

function remembered(owner: string): Remembered | undefined {
  try {
    const kept = JSON.parse(localStorage.getItem(keyOf(owner)) ?? 'null') as Remembered | null;
    if (!kept) return undefined;
    return { seen: Number(kept.seen) || 0, folded: Number(kept.folded) || 0 };
  } catch {
    return undefined;
  }
}

function remember(owner: string, what: Remembered): void {
  try {
    localStorage.setItem(keyOf(owner), JSON.stringify(what));
  } catch {
    // Without storage, no page can tell a new scrap from an old one, and none is told.
  }
}
