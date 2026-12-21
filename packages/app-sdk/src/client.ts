import {
  type CallError,
  type CallName,
  type Calls,
  type Group,
  HASH_PARENT,
  HASH_TOKEN,
  type Person,
  PROTOCOL,
  type Request,
  type Response,
} from './protocol.js';

export type { CallError, Group, Person };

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
  /** The height of the page's content, or the one given. */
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
        height: Math.ceil(height ?? document.documentElement.scrollHeight),
      });
    },
  };
}
