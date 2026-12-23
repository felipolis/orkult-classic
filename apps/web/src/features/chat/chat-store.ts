'use client';

import { useSyncExternalStore } from 'react';
import type { ChatFriend, ChatPerson, ChoiceName, FriendsAnswer } from './shapes.ts';

/** A conversation open at the foot of the page. */
export type ChatWindow = { userId: string; minimized: boolean; tall: boolean };

type ChatState = {
  /** False until the first answer, and again once the person is signed out. */
  on: boolean;
  choice: ChoiceName;
  online: ChatFriend[];
  /** Everyone the windows may need a name for. */
  people: Record<string, ChatPerson>;
  windows: ChatWindow[];
  rosterOpen: boolean;
};

/** More windows than fit beside the list close the oldest. */
const MOST_WINDOWS = 3;
/** What stays open from one page to the next, and after F5, while the tab is open. */
const KEPT = 'orkult:chat';

/** Whose windows these are: another account signed in on the tab starts with nothing open. */
let owner = '';

let state: ChatState = {
  on: false,
  choice: 'available',
  online: [],
  people: {},
  windows: [],
  rosterOpen: false,
};
const listeners = new Set<() => void>();

function change(next: Partial<ChatState>): void {
  state = { ...state, ...next };
  if (next.windows || next.rosterOpen !== undefined) keep();
  for (const listener of listeners) listener();
}

export function useChat(): ChatState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => state,
  );
}

/** The windows and the list as they were on the last page of this tab, if they were this account's. */
export function restore(account: string): void {
  owner = account;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEPT) ?? '{}') as Partial<ChatState> & {
      owner?: unknown;
    };
    if (kept.owner !== account) {
      sessionStorage.removeItem(KEPT);
      change({ on: false, windows: [], rosterOpen: false, people: {} });
      return;
    }
    const windows = Array.isArray(kept.windows)
      ? kept.windows
          .filter((each): each is ChatWindow => /^[1-9]\d{0,18}$/.test(String(each?.userId)))
          .map(({ userId, minimized, tall }) => ({
            userId,
            minimized: !!minimized,
            tall: !!tall,
          }))
          .slice(-MOST_WINDOWS)
      : [];
    change({
      windows,
      rosterOpen: kept.rosterOpen === true,
      people: typeof kept.people === 'object' && kept.people ? kept.people : {},
    });
  } catch {
    // A tab without storage starts with nothing open.
  }
}

function keep(): void {
  const open = new Set(state.windows.map(({ userId }) => userId));
  const people = Object.fromEntries(
    Object.entries(state.people).filter(([userId]) => open.has(userId)),
  );
  try {
    sessionStorage.setItem(
      KEPT,
      JSON.stringify({ owner, windows: state.windows, rosterOpen: state.rosterOpen, people }),
    );
  } catch {
    // Without storage, the windows only last for this page.
  }
}

export function friendsArrived({ choice, online, unread }: FriendsAnswer): void {
  const people = { ...state.people };
  for (const person of [...online, ...unread]) people[person.userId] = person;
  change({ on: true, choice, online, people });
  // A line written while the person was away opens its window, as soon as they are back: the
  // oldest first, so the newest ends beside the list, and only where there is room left.
  for (const person of unread.toReversed()) {
    if (state.windows.length >= MOST_WINDOWS) break;
    openWindow(person, { focus: false });
  }
}

export function isOpen(userId: string): boolean {
  return state.windows.some((each) => each.userId === userId);
}

export function signedOut(): void {
  change({ on: false, windows: [], rosterOpen: false, people: {} });
}

export function chose(choice: ChoiceName): void {
  change({ choice });
}

export function knowPerson(person: ChatPerson): void {
  change({ people: { ...state.people, [person.userId]: person } });
}

/** Opens a conversation, or brings an open one back from minimized. */
export function openWindow(person: ChatPerson, { focus = true } = {}): void {
  const people = { ...state.people, [person.userId]: person };
  const open = state.windows.find(({ userId }) => userId === person.userId);
  if (open) {
    if (focus && open.minimized) toggleWindow(person.userId);
    change({ people });
    return;
  }
  change({
    people,
    windows: [...state.windows, { userId: person.userId, minimized: false, tall: false }].slice(
      -MOST_WINDOWS,
    ),
  });
  if (focus) focusWindow(person.userId);
}

export function closeWindow(userId: string): void {
  change({ windows: state.windows.filter((each) => each.userId !== userId) });
}

export function toggleWindow(userId: string): void {
  change({
    windows: state.windows.map((each) =>
      each.userId === userId ? { ...each, minimized: !each.minimized } : each,
    ),
  });
}

export function toggleTall(userId: string): void {
  change({
    windows: state.windows.map((each) =>
      each.userId === userId ? { ...each, tall: !each.tall, minimized: false } : each,
    ),
  });
}

export function toggleRoster(): void {
  change({ rosterOpen: !state.rosterOpen });
}

/** Puts the cursor in the window's box, once it is drawn. */
function focusWindow(userId: string): void {
  requestAnimationFrame(() => {
    document.querySelector<HTMLTextAreaElement>(`[data-chat-input="${userId}"]`)?.focus();
  });
}
