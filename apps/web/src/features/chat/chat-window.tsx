'use client';

import { MAX_CHAT_LINE } from '@orkult/contracts/chat-rules';
import { SCRAP_SMILEYS, SMILEYS_AT } from '@orkult/contracts/scrap-rules';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { FormattedHtml } from '@/components/formatted-html.tsx';
import { writeMessageLink } from '@/features/messages/links.ts';
import { reportLink } from '@/features/moderation/links.ts';
import { profileLink } from '@/features/people/names.ts';
import { scrapsLink } from '@/features/scraps/links.ts';
import { listenLive } from '@/lib/live-connection.ts';
import { askChat } from './chat-api.ts';
import styles from './chat-dock.module.css';
import {
  type ChatWindow,
  closeWindow,
  knowPerson,
  toggleTall,
  toggleWindow,
  useChat,
} from './chat-store.ts';
import { PresenceDot } from './presence-dot.tsx';
import type { ChatLine, LinesAnswer, PresenceName, SendAnswer } from './shapes.ts';
import { useDismiss } from './use-dismiss.ts';

/** A line that did not go is tried again after these waits, then left for the person to retry. */
const RETRY_AFTER_MS = [1_000, 3_000, 8_000];
/** A gap this long between two lines shows the time of the second. */
const TIME_AFTER_MS = 5 * 60 * 1_000;
/** Close enough to the bottom to follow new lines. */
const FOLLOW_WITHIN_PX = 40;

/** A line typed here, on its way. */
type Pending = { clientId: string; text: string; failed: boolean };
type Notice =
  { kind: 'wait'; seconds: number } | { kind: 'tooLong' | 'notFriends' | 'unavailable' };

type ChatWindowBoxProps = { window: ChatWindow; presence: PresenceName };

/**
 * One conversation, as the window of Google Talk in the orkut of 2008: a blue bar with the
 * presence and the name, the lines with who said each, and a box to type in.
 */
export function ChatWindowBox({ window, presence }: ChatWindowBoxProps) {
  const t = useTranslations('Chat');
  const { userId, minimized, tall } = window;
  const person = useChat().people[userId];
  const [lines, setLines] = useState<ChatLine[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<Pending[]>([]);
  const [notice, setNotice] = useState<Notice>();
  const [draft, setDraft] = useState('');
  const [picking, setPicking] = useState(false);
  const [options, setOptions] = useState(false);
  const [fresh, setFresh] = useState(false);
  const linesBox = useRef<HTMLDivElement>(null);
  const optionsHolder = useRef<HTMLDivElement>(null);
  const pickerHolder = useRef<HTMLDivElement>(null);
  const closeOptions = useCallback(() => setOptions(false), []);
  const closePicker = useCallback(() => setPicking(false), []);
  useDismiss(optionsHolder, options, closeOptions);
  useDismiss(pickerHolder, picking, closePicker);
  const following = useRef(true);
  const lastNumber = useRef(0);
  const markedRead = useRef(0);

  const add = useCallback((more: ChatLine[]) => {
    if (more.length === 0) return;
    setLines((shown) => {
      const known = new Set(shown.map(({ number }) => number));
      const merged = [...shown, ...more.filter(({ number }) => !known.has(number))];
      merged.sort((a, b) => a.number - b.number);
      lastNumber.current = merged.at(-1)?.number ?? 0;
      return merged;
    });
  }, []);

  // The newest lines, then whatever comes after them. A sign that comes before the newest
  // lines arrive waits for them: only then is it known where the window stands.
  useEffect(() => {
    let stopped = false;
    let loaded = false;
    let owed = false;
    const catchUp = async () => {
      if (!loaded) {
        owed = true;
        return;
      }
      let more = true;
      while (more && !stopped) {
        const answer = await askChat<LinesAnswer>(
          `lines?with=${userId}&after=${lastNumber.current}`,
        );
        if (!answer.ok || stopped) return;
        add(answer.body.lines);
        if (answer.body.lines.some(({ authorId }) => authorId === userId)) setFresh(true);
        more = answer.body.more;
      }
    };
    void (async () => {
      const answer = await askChat<LinesAnswer>(`lines?with=${userId}`);
      if (stopped) return;
      setLoading(false);
      if (answer.ok) {
        if (answer.body.person) knowPerson(answer.body.person);
        add(answer.body.lines);
        setHasOlder(answer.body.more);
        lastNumber.current = answer.body.lines.at(-1)?.number ?? 0;
      }
      loaded = true;
      if (owed && answer.ok) await catchUp();
    })();
    const stop = listenLive((event) => {
      if (event.kind === 'reset') void catchUp();
      else if (event.notice.changed === 'chat' && event.notice.with === userId) void catchUp();
    });
    return () => {
      stopped = true;
      stop();
    };
  }, [userId, add]);

  // What the window shows was seen: the other pages of the person stop calling it new.
  const theirLast = lines.findLast(({ authorId }) => authorId === userId)?.number ?? 0;
  useEffect(() => {
    if (minimized) return;
    const markSeen = () => {
      if (document.visibilityState !== 'visible' || theirLast <= markedRead.current) return;
      markedRead.current = theirLast;
      setFresh(false);
      void askChat('read', { with: userId, upTo: lastNumber.current });
    };
    markSeen();
    document.addEventListener('visibilitychange', markSeen);
    return () => document.removeEventListener('visibilitychange', markSeen);
  }, [minimized, theirLast, userId]);

  // New lines keep the window at the bottom, unless the person went back to read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: drawn again for each new line.
  useEffect(() => {
    const box = linesBox.current;
    if (box && following.current) box.scrollTop = box.scrollHeight;
  }, [lines.length, pending.length, minimized, tall]);

  const loadOlder = async () => {
    const first = lines[0]?.number;
    if (!hasOlder || first === undefined || loading) return;
    setLoading(true);
    const box = linesBox.current;
    const fromBottom = box ? box.scrollHeight - box.scrollTop : 0;
    const answer = await askChat<LinesAnswer>(`lines?with=${userId}&before=${first}`);
    setLoading(false);
    if (!answer.ok) return;
    setLines((shown) => [...answer.body.lines, ...shown]);
    setHasOlder(answer.body.more);
    requestAnimationFrame(() => {
      if (box) box.scrollTop = box.scrollHeight - fromBottom;
    });
  };

  const send = async (line: Pending, tries = 0): Promise<void> => {
    const answer = await askChat<SendAnswer>('send', {
      to: userId,
      clientId: line.clientId,
      text: line.text,
    });
    const settle = () => setPending((all) => all.filter((each) => each.clientId !== line.clientId));
    if (answer.ok) {
      const { body } = answer;
      if ('sent' in body) add([body.sent]);
      else {
        setDraft((typed) => typed || line.text);
        setNotice(
          'waitSeconds' in body
            ? { kind: 'wait', seconds: body.waitSeconds }
            : { kind: body.denied === 'tooLong' ? 'tooLong' : 'notFriends' },
        );
      }
      settle();
      return;
    }
    const wait = RETRY_AFTER_MS[tries];
    if (answer.tryAgain && wait !== undefined) {
      await new Promise((done) => setTimeout(done, wait));
      return send(line, tries + 1);
    }
    setPending((all) =>
      all.map((each) => (each.clientId === line.clientId ? { ...each, failed: true } : each)),
    );
    setNotice({ kind: 'unavailable' });
  };

  const typed = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    if (text.length > MAX_CHAT_LINE) {
      setNotice({ kind: 'tooLong' });
      return;
    }
    const line = { clientId: crypto.randomUUID(), text, failed: false };
    setDraft('');
    setNotice(undefined);
    following.current = true;
    setPending((all) => [...all, line]);
    void send(line);
  };

  const retry = (line: Pending) => {
    setNotice(undefined);
    setPending((all) =>
      all.map((each) => (each.clientId === line.clientId ? { ...each, failed: false } : each)),
    );
    void send(line);
  };

  // Closed without being read, the lines are read all the same: the window does not come back.
  const close = () => {
    if (theirLast > markedRead.current) {
      void askChat('read', { with: userId, upTo: lastNumber.current });
    }
    closeWindow(userId);
  };

  const name = person?.name ?? '';
  const firstName = person?.firstName ?? '';

  return (
    <section
      className={`${styles.window} ${minimized ? styles.minimized : ''} ${tall ? styles.tall : ''}`}
      aria-label={t('with', { name })}
    >
      <header className={`${styles.windowTitle} ${fresh && minimized ? styles.fresh : ''}`}>
        <button type="button" className={styles.titleName} onClick={() => toggleWindow(userId)}>
          <PresenceDot presence={presence} />
          <span>{name}</span>
          <span className={styles.hidden}>, {t(`presence.${presence}`)}</span>
        </button>
        <button type="button" className={styles.titleButton} onClick={() => toggleWindow(userId)}>
          <span aria-hidden>_</span>
          <span className={styles.hidden}>{t(minimized ? 'restore' : 'minimize')}</span>
        </button>
        <button type="button" className={styles.titleButton} onClick={() => toggleTall(userId)}>
          <span aria-hidden>□</span>
          <span className={styles.hidden}>{t(tall ? 'shorter' : 'taller')}</span>
        </button>
        <button type="button" className={styles.titleButton} onClick={close}>
          <span aria-hidden>x</span>
          <span className={styles.hidden}>{t('close')}</span>
        </button>
      </header>
      {!minimized && (
        <>
          <div
            className={styles.lines}
            ref={linesBox}
            role="log"
            aria-label={t('with', { name })}
            onScroll={(event) => {
              const box = event.currentTarget;
              following.current =
                box.scrollHeight - box.scrollTop - box.clientHeight < FOLLOW_WITHIN_PX;
              if (box.scrollTop === 0) void loadOlder();
            }}
          >
            {hasOlder && (
              <button type="button" className={styles.older} onClick={loadOlder}>
                {loading ? t('loading') : t('older')}
              </button>
            )}
            {lines.map((line, at) => {
              const before = lines[at - 1];
              const mine = line.authorId !== userId;
              return (
                <div key={line.number}>
                  {(!before || line.sentAt - before.sentAt >= TIME_AFTER_MS) && (
                    <p className={styles.time}>{timeOf(line.sentAt)}</p>
                  )}
                  <p className={styles.line}>
                    {before?.authorId !== line.authorId && <b>{mine ? t('me') : firstName}: </b>}
                    <FormattedHtml html={line.html} inline />
                  </p>
                </div>
              );
            })}
            {pending.map((line) => (
              <p key={line.clientId} className={`${styles.line} ${styles.pending}`}>
                <b>{t('me')}: </b>
                {line.text}
                {line.failed && (
                  <button type="button" className={styles.retry} onClick={() => retry(line)}>
                    {t('retry')}
                  </button>
                )}
              </p>
            ))}
            {presence === 'offline' && !loading && (
              <p className={styles.note}>{t('offlineNote', { name: firstName })}</p>
            )}
          </div>
          {notice && (
            <p className={styles.notice} role="status">
              {notice.kind === 'wait'
                ? t('wait', { seconds: notice.seconds })
                : t(`denied.${notice.kind}`)}
            </p>
          )}
          <textarea
            className={styles.input}
            data-chat-input={userId}
            aria-label={t('typeTo', { name })}
            value={draft}
            maxLength={MAX_CHAT_LINE}
            rows={2}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={typed}
          />
          <footer className={styles.windowFooter}>
            <div className={styles.menuHolder} ref={optionsHolder}>
              <button
                type="button"
                className={styles.options}
                aria-expanded={options}
                onClick={() => setOptions(!options)}
              >
                {t('options')} <span aria-hidden>▸</span>
              </button>
              {options && (
                <ul className={styles.menu}>
                  <li>
                    <a href={profileLink(userId)}>{t('viewProfile')}</a>
                  </li>
                  <li>
                    <a href={scrapsLink(userId)}>{t('writeScrap')}</a>
                  </li>
                  <li>
                    <a href={writeMessageLink({ uid: userId })}>{t('writeMessage')}</a>
                  </li>
                  <li>
                    <a href={reportLink('chat', userId)}>{t('report')}</a>
                  </li>
                </ul>
              )}
            </div>
            <div className={styles.menuHolder} ref={pickerHolder}>
              <button
                type="button"
                className={styles.smileyButton}
                aria-expanded={picking}
                onClick={() => setPicking(!picking)}
              >
                <Image src={`${SMILEYS_AT}/smile.png`} alt={t('smileys')} width={15} height={15} />
              </button>
              {picking && (
                <div className={styles.picker}>
                  {SCRAP_SMILEYS.map(({ code, name: smiley }) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setDraft((typedSoFar) => `${typedSoFar}${typedSoFar ? ' ' : ''}${code}`);
                        setPicking(false);
                        document
                          .querySelector<HTMLTextAreaElement>(`[data-chat-input="${userId}"]`)
                          ?.focus();
                      }}
                    >
                      <Image
                        src={`${SMILEYS_AT}/${smiley}.png`}
                        alt={code}
                        width={15}
                        height={15}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </footer>
        </>
      )}
    </section>
  );
}

function timeOf(at: number): string {
  return new Date(at).toLocaleTimeString(document.documentElement.lang || undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}
