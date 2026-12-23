'use client';

import { AWAY_AFTER_SECONDS, KEEP_ONLINE_EVERY_SECONDS } from '@orkult/contracts/chat-rules';
import { redrawsPage } from '@orkult/contracts/live';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect } from 'react';
import { settingsLink } from '@/features/settings/links.ts';
import { listenLive } from '@/lib/live-connection.ts';
import { askChat } from './chat-api.ts';
import styles from './chat-dock.module.css';
import {
  chose,
  friendsArrived,
  isOpen,
  openWindow,
  restore,
  signedOut,
  toggleRoster,
  useChat,
} from './chat-store.ts';
import { ChatWindowBox } from './chat-window.tsx';
import { PresenceDot } from './presence-dot.tsx';
import type { FriendsAnswer, HereAnswer } from './shapes.ts';

/** Notices close together become one new look at the list. */
const GATHER_MS = 300;
/** The last touch of the person on any tab of the site, so one idle tab does not say "ausente". */
const LAST_TOUCH = 'orkult:chat:touched';
/** A touch is written down at most this often. */
const TOUCH_EVERY_MS = 5_000;

type ChatDockProps = {
  owner: string;
  /** What else opens at the bottom right, beside the windows: there even while the chat is away. */
  children?: ReactNode;
};

/**
 * The chat bar at the foot of every page, as in November 2008: "bate-papo (N)" opens the friends
 * on line, and each conversation is a window above the bar, on the right, that stays open from
 * page to page.
 */
export function ChatDock({ owner, children }: ChatDockProps) {
  const t = useTranslations('Chat');
  const { on, online, windows, rosterOpen, choice } = useChat();

  useEffect(() => {
    restore(owner);
    let stopped = false;
    let gathering: ReturnType<typeof setTimeout> | undefined;
    let lastTouch = Date.now();

    const lookAgain = async () => {
      const answer = await askChat<FriendsAnswer>('friends');
      if (stopped) return;
      if (answer.ok) friendsArrived(answer.body);
      else if (answer.signedOut) signedOut();
    };
    const lookSoon = () => {
      clearTimeout(gathering);
      gathering = setTimeout(lookAgain, GATHER_MS);
    };
    const beat = async () => {
      const answer = await askChat<HereAnswer>('here', { idleSeconds: idleSeconds() });
      if (stopped) return;
      if (answer.ok) chose(answer.body.choice);
      else if (answer.signedOut) signedOut();
    };
    const touched = () => {
      const now = Date.now();
      if (now - lastTouch < TOUCH_EVERY_MS) return;
      const wasAway = now - Math.max(lastTouch, readTouch()) >= AWAY_AFTER_SECONDS * 1_000;
      lastTouch = now;
      writeTouch(now);
      // Back from "ausente": friends see it now, not at the next beat.
      if (wasAway) void beat();
    };

    void beat().then(lookAgain);
    const beating = setInterval(beat, KEEP_ONLINE_EVERY_SECONDS * 1_000);
    // Who is on line, and who wrote: a line from someone whose window is closed opens it. The
    // open windows read their own lines.
    const stopListening = listenLive((event) => {
      if (event.kind === 'reset') lookSoon();
      // An open window follows its own conversation; only the others may open one.
      else if (event.notice.changed === 'chat') {
        if (!isOpen(event.notice.with)) lookSoon();
      } else if (!redrawsPage(event.notice)) lookSoon();
    });
    const touches = ['pointerdown', 'keydown', 'pointermove', 'scroll'] as const;
    for (const kind of touches) addEventListener(kind, touched, { passive: true });
    writeTouch(lastTouch);
    return () => {
      stopped = true;
      clearTimeout(gathering);
      clearInterval(beating);
      stopListening();
      for (const kind of touches) removeEventListener(kind, touched);
    };
  }, [owner]);

  return (
    <>
      {/* Room after the footer, so the bar never covers it. */}
      {on && <div className={styles.room} />}
      <div className={styles.dock}>
        <div className={styles.windows}>
          {children}
          {on &&
            windows.map((window) => (
              <ChatWindowBox
                key={window.userId}
                window={window}
                presence={
                  online.find(({ userId }) => userId === window.userId)?.presence ?? 'offline'
                }
              />
            ))}
          {on && rosterOpen && (
            <section className={styles.roster} aria-label={t('title')}>
              <header className={styles.rosterTitle}>
                <span>{t('title')}</span>
                <button type="button" className={styles.titleButton} onClick={toggleRoster}>
                  <span aria-hidden>_</span>
                  <span className={styles.hidden}>{t('minimize')}</span>
                </button>
              </header>
              {online.length === 0 ? (
                <p className={styles.nobody}>{t('nobodyOnline')}</p>
              ) : (
                <ul className={styles.friends}>
                  {online.map((friend) => (
                    <li key={friend.userId}>
                      <button
                        type="button"
                        className={styles.friend}
                        onClick={() => openWindow(friend)}
                        aria-label={`${friend.name}, ${t(`presence.${friend.presence}`)}`}
                      >
                        <PresenceDot presence={friend.presence} />
                        {friend.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <footer className={styles.rosterFooter}>
                <a href={settingsLink('chat')}>{t('editList')}</a>
              </footer>
            </section>
          )}
        </div>
        {on && (
          <div className={styles.bar}>
            <button
              type="button"
              className={styles.barButton}
              aria-expanded={rosterOpen}
              onClick={toggleRoster}
            >
              <PresenceDot presence={choice} />
              {t('bar', { count: online.length })}
            </button>
          </div>
        )}
      </div>
    </>
  );
}

function idleSeconds(): number {
  return Math.max(0, Math.floor((Date.now() - readTouch()) / 1_000));
}

function readTouch(): number {
  const kept = Number(localStorage.getItem(LAST_TOUCH));
  return Number.isFinite(kept) && kept > 0 ? kept : Date.now();
}

function writeTouch(at: number): void {
  try {
    localStorage.setItem(LAST_TOUCH, String(at));
  } catch {
    // Without storage, each tab counts its own touches.
  }
}
