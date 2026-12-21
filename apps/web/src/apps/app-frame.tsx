'use client';

import {
  CALL_NAMES,
  type CallError,
  type CallName,
  type Calls,
  PROTOCOL,
  type Request,
  type Response,
} from '@orkult/app-sdk/protocol';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { profileLink } from '../people/names.ts';
import styles from './app-frame.module.css';
import { answerApp, reopenApp } from './bridge-actions.ts';
import type { OpenedFrame, ViewName } from './frame-types.ts';
import { canvasLink } from './links.ts';
import { type MessageAsked, MessageBox } from './message-box.tsx';

/** How tall each view starts, and how far an app may make it grow or shrink. */
const HEIGHTS: Record<ViewName, { start: number; least: number; most: number }> = {
  // The box of 2008: 280 pixels, up to 500.
  profile: { start: 280, least: 50, most: 500 },
  // Inferred: the whole page grows with what the app shows.
  canvas: { start: 600, least: 200, most: 4_000 },
};
/** An app that keeps failing its token is not opened again more often than this. */
const REOPEN_AFTER_MS = 60_000;

type AppFrameProps = {
  opened: OpenedFrame;
  ownerId: string;
  appId: string;
  view: ViewName;
  title: string;
};

/**
 * An app, in a frame of its own site. It cannot touch the page: it runs on another origin, may
 * not move the page away, and only talks to it with postMessage. Every message is checked to
 * come from this frame and from the app's origin, and every answer goes only to that origin. The
 * page calls with the token it gave the frame, whatever token a message brings.
 */
export function AppFrame({ opened, ownerId, appId, view, title }: AppFrameProps) {
  const t = useTranslations('AppFrame');
  const frame = useRef<HTMLIFrameElement>(null);
  const [current, setCurrent] = useState(opened);
  const [height, setHeight] = useState(HEIGHTS[view].start);
  const [asked, setAsked] = useState<MessageAsked>();
  const reopenedAt = useRef(0);
  // The frame gets its address only once the page listens to it: an app that talks right away,
  // from a cached page, would otherwise talk before anyone hears it and wait for nothing.
  const [listening, setListening] = useState<OpenedFrame>();

  useEffect(() => {
    const limits = HEIGHTS[view];

    function reply(id: number, answer: { result: unknown } | { error: CallError }): void {
      const response = { protocol: PROTOCOL, id, ...answer } as Response;
      frame.current?.contentWindow?.postMessage(response, current.origin);
    }

    async function reopen(): Promise<void> {
      if (Date.now() - reopenedAt.current < REOPEN_AFTER_MS) return;
      reopenedAt.current = Date.now();
      const again = await reopenApp(ownerId, appId, view);
      if (again) setCurrent(again);
    }

    async function handle(request: Request): Promise<void> {
      if (request.call === 'adjustHeight') {
        const asked = (request.args as Calls['adjustHeight']['args']).height;
        if (Number.isFinite(asked)) {
          setHeight(Math.min(limits.most, Math.max(limits.least, Math.round(asked))));
        }
        return reply(request.id, { result: null });
      }
      if (request.call === 'navigateTo') {
        const place = request.args as Calls['navigateTo']['args'];
        if (place?.to === 'canvas') return window.location.assign(canvasLink(appId, ownerId));
        if (place?.to === 'profile' && /^\d{1,20}$/.test(place.userId)) {
          return window.location.assign(profileLink(place.userId));
        }
        return reply(request.id, { error: 'invalid' });
      }
      if (request.call === 'sendMessage') {
        const args = request.args as Calls['sendMessage']['args'];
        return setAsked({
          token: current.token,
          ...args,
          answer: (answer) => {
            setAsked(undefined);
            reply(request.id, answer);
          },
        });
      }
      let answer: Awaited<ReturnType<typeof answerApp>>;
      try {
        answer = await answerApp({ ...request, token: current.token });
      } catch {
        answer = { error: 'unavailable' };
      }
      reply(request.id, answer);
      if ('error' in answer && answer.error === 'expired') await reopen();
    }

    function listen(event: MessageEvent<unknown>): void {
      if (event.source !== frame.current?.contentWindow || event.origin !== current.origin) return;
      const request = event.data as Partial<Request> | null;
      if (
        request?.protocol !== PROTOCOL ||
        typeof request.id !== 'number' ||
        typeof request.token !== 'string' ||
        !CALL_NAMES.includes(request.call as CallName)
      ) {
        return;
      }
      void handle(request as Request);
    }

    window.addEventListener('message', listen);
    setListening(current);
    return () => window.removeEventListener('message', listen);
  }, [current, ownerId, appId, view]);

  return (
    <>
      <iframe
        ref={frame}
        className={styles.frame}
        src={listening === current ? current.frameUrl : undefined}
        title={t('frame', { title })}
        height={height}
        // Its own origin, its scripts and forms, and links that open apart; never the page.
        sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        loading={view === 'profile' ? 'lazy' : 'eager'}
      />
      {asked && <MessageBox asked={asked} appTitle={title} />}
    </>
  );
}
