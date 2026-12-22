/**
 * orkult.js, the kit of an app that runs inside Orkult: connect() reaches the page around the app.
 *
 *   import { connect } from './orkult.js';
 *   const orkult = connect();
 *   const [viewer] = await orkult.people('viewer');
 *
 * One file with nothing to install, which Orkult gives to developers as it is; the manual is in
 * "desenvolvedores". MIT license.
 */

/** A call the page answered with an error. */
export class OrkultError extends Error {
  constructor(readonly reason: CallError) {
    super(reason);
    this.name = 'OrkultError';
  }
}

/** Longer than this, the page is gone or never was. */
const WAIT_MS = 30_000;
/** The message box waits for the person, however long they take. */
const UNHURRIED: ReadonlySet<CallName> = new Set(['sendMessage']);

export type Orkult = {
  /** For the app's own server, which shows it to Orkult's REST API as "Bearer". */
  readonly token: string;
  people(group: Group): Promise<Person[]>;
  getData(group: Group, keys?: string[]): Promise<Record<string, Record<string, string>>>;
  setData(key: string, value: string): Promise<void>;
  postActivity(title: string): Promise<void>;
  sendMessage(message: Calls['sendMessage']['args']): Promise<'sent' | 'cancelled'>;
  /** The app on its owner's page, or a person's profile, in the whole window. */
  navigateTo(place: Calls['navigateTo']['args']): Promise<void>;
  /** The height of the page's content, or the one given; call it whenever the content changes. */
  adjustHeight(height?: number): Promise<void>;
};

/**
 * Connects the app to the Orkult page it runs in. Reads the token and the page's origin that
 * Orkult wrote after "#", then takes them out of the address, so nothing else on the page or
 * in its history sees the token. Null when the app was not opened by Orkult.
 */
export function connect(): Orkult | null {
  const hash = new URLSearchParams(location.hash.slice(1));
  const given = hash.get(HASH_TOKEN);
  const origin = URL.parse(hash.get(HASH_PARENT) ?? '')?.origin;
  if (!given || !origin || origin === 'null' || window.parent === window) return null;
  const token: string = given;
  const parent: string = origin;
  history.replaceState(history.state, '', location.pathname + location.search);

  let lastId = 0;
  const waiting = new Map<number, (response: Response) => void>();
  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (event.source !== window.parent || event.origin !== parent) return;
    const response = event.data as Partial<Response> | null;
    if (response?.protocol !== PROTOCOL || typeof response.id !== 'number') return;
    waiting.get(response.id)?.(response as Response);
  });

  function ask<Name extends CallName>(
    call: Name,
    args: Calls[Name]['args'],
  ): Promise<Calls[Name]['result']> {
    const id = ++lastId;
    return new Promise((resolve, reject) => {
      const timer = UNHURRIED.has(call)
        ? undefined
        : setTimeout(() => finish({ protocol: PROTOCOL, id, error: 'unavailable' }), WAIT_MS);
      function finish(response: Response): void {
        clearTimeout(timer);
        waiting.delete(id);
        if ('error' in response) reject(new OrkultError(response.error));
        else resolve(response.result as Calls[Name]['result']);
      }
      waiting.set(id, finish);
      const request: Request<Name> = { protocol: PROTOCOL, id, call, args, token };
      window.parent.postMessage(request, parent);
    });
  }

  return {
    token,
    people: (group) => ask('people', { group }),
    getData: (group, keys = []) => ask('getData', { group, keys }),
    setData: async (key, value) => {
      await ask('setData', { key, value });
    },
    postActivity: async (title) => {
      await ask('postActivity', { title });
    },
    sendMessage: (message) => ask('sendMessage', message),
    navigateTo: async (place) => {
      await ask('navigateTo', place);
    },
    adjustHeight: async (height) => {
      await ask('adjustHeight', {
        // Never scrollHeight, which is at least the frame's own: the app could only grow.
        height: Math.ceil(height ?? document.documentElement.getBoundingClientRect().height),
      });
    },
  };
}

/*
 * The messages between an app and the Orkult page it runs in, sent with postMessage. The app
 * asks; the page answers each request once, with the same id. Both check who sent each message:
 * the page, that it came from the app's own frame and origin; the app, that it came from the
 * page's origin, which Orkult wrote after "#" when it opened the frame.
 */

/** Marks every message of this protocol, so neither side mistakes another script's for one. */
export const PROTOCOL = 'orkult-apps/1';

/** Who to ask about, as OpenSocial 0.8 names them. */
export type Group = 'viewer' | 'owner' | 'viewerFriends' | 'ownerFriends';
export const GROUPS: readonly Group[] = ['viewer', 'owner', 'viewerFriends', 'ownerFriends'];

/** What an app learns of a person: never an e-mail, phone, birthday or address. */
export type Person = {
  userId: string;
  name: string;
  /** Empty when there is none to show. */
  photoUrl: string;
  profileUrl: string;
  hasApp: boolean;
};

/** Each call, what it takes and what it gives back. */
export type Calls = {
  people: { args: { group: Group }; result: Person[] };
  /** Each person's keys and values, by their id; only those who have the app. */
  getData: {
    args: { group: Group; keys: string[] };
    result: Record<string, Record<string, string>>;
  };
  /** Only the viewer's own; an empty value deletes the key. */
  setData: { args: { key: string; value: string }; result: null };
  /** An update to the owner's friends: only their own use of the app. */
  postActivity: { args: { title: string }; result: null };
  /**
   * Opens the page's own box, where the person sees the message and may change it before it
   * goes: the app never sends one alone.
   */
  sendMessage: {
    args: { recipientIds: string[]; title: string; body: string };
    result: 'sent' | 'cancelled';
  };
  /**
   * Takes the whole page to the app on its owner's page, or to someone's profile, as
   * requestNavigateTo did: the frame cannot move the page, and the page writes the address.
   */
  navigateTo: { args: { to: 'canvas' } | { to: 'profile'; userId: string }; result: null };
  /** The height the app needs, which the page gives it within the view's limits. */
  adjustHeight: { args: { height: number }; result: null };
};

export type CallName = keyof Calls;
export const CALL_NAMES: readonly CallName[] = [
  'people',
  'getData',
  'setData',
  'postActivity',
  'sendMessage',
  'navigateTo',
  'adjustHeight',
];

/** Why a call did nothing. */
export type CallError =
  /** Its hour is over, or the app was removed: the page opens the app again. */
  | 'expired'
  /** More than the 10 KB an app keeps of a person. */
  | 'tooBig'
  /** The person does not have the app. */
  | 'notAdded'
  /** Updates come only from the owner's own use of the app. */
  | 'notOwner'
  /** The person unchecked "Postar atualizações para os meus amigos". */
  | 'turnedOff'
  /** The day's limit. */
  | 'tooMany'
  /** A recipient who is not a friend. */
  | 'notFriends'
  /** Not approved yet: only its developer uses it, and it posts and sends nothing to others. */
  | 'notApproved'
  /** Too many messages in the hour: later. */
  | 'wait'
  /** Not a call this page knows, or not as it takes it. */
  | 'invalid'
  /** Orkult did not answer: later. */
  | 'unavailable';

export type Request<Name extends CallName = CallName> = {
  protocol: typeof PROTOCOL;
  id: number;
  call: Name;
  args: Calls[Name]['args'];
  /** The token the frame was opened with. */
  token: string;
};

export type Response<Name extends CallName = CallName> =
  | { protocol: typeof PROTOCOL; id: number; result: Calls[Name]['result'] }
  | { protocol: typeof PROTOCOL; id: number; error: CallError };

/** What Orkult writes after "#" in the frame's address. */
export const HASH_TOKEN = 'token';
export const HASH_PARENT = 'parent';
