'use client';

import { type LiveNotice, readLiveNotice } from '@orkult/contracts/live';

/** What the tab hears from Tempo real: a notice, or "everything may have changed". */
export type LiveEvent = { kind: 'notice'; notice: LiveNotice } | { kind: 'reset' };
type Listener = (event: LiveEvent) => void;

/** When Tempo real said no, such as without Redis, it is asked again after these waits. */
const REOPEN_AFTER_MS = [2_000, 5_000, 15_000, 30_000, 60_000];

const listeners = new Set<Listener>();
let live: EventSource | undefined;
let reopening: ReturnType<typeof setTimeout> | undefined;
let failures = 0;

/**
 * Listens to Tempo real while anyone in the tab listens: one connection for the page and the
 * chat together, since Tempo real lets each person keep only a few open.
 */
export function listenLive(listener: Listener): () => void {
  listeners.add(listener);
  if (listeners.size === 1) open();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) close();
  };
}

function tell(event: LiveEvent): void {
  for (const listener of listeners) listener(event);
}

function open(): void {
  live = new EventSource('/live');
  live.addEventListener('notice', (message) => {
    const notice = readLiveNotice(message.data);
    if (notice) tell({ kind: 'notice', notice });
  });
  // Away too long to be told what was missed: everything is read again.
  live.addEventListener('reset', () => tell({ kind: 'reset' }));
  live.addEventListener('open', () => {
    // A new connection knows nothing of before: what came in between is read again.
    if (failures > 0) tell({ kind: 'reset' });
    failures = 0;
  });
  // A fall of the network is retried by the browser itself, which says the last notice it got.
  // An answer other than "yes" closes it for good: then it is opened again here.
  live.addEventListener('error', () => {
    if (live?.readyState !== EventSource.CLOSED) return;
    const wait = REOPEN_AFTER_MS[Math.min(failures, REOPEN_AFTER_MS.length - 1)];
    failures += 1;
    reopening = setTimeout(open, wait);
  });
}

function close(): void {
  clearTimeout(reopening);
  live?.close();
  live = undefined;
  failures = 0;
}
