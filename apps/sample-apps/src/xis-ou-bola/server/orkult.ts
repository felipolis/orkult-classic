import type { Player } from '../rules.ts';

/** What Orkult said of a token, asked again after this long. */
const REMEMBER_MS = 60_000;
/** Tokens remembered at most; the oldest are forgotten first. */
const MOST_REMEMBERED = 5_000;
const WAIT_MS = 5_000;

/** Who plays, and the friends they may play with, by id, with their names of now. */
export type Seat = { player: Player; friends: Map<string, Player> };

type Remembered = { seat: Seat; until: number };

/**
 * Who is playing, as Orkult says: the page sends the token the app was opened with, and Orkult's
 * REST API answers whose it is and who their friends are. A token of another app is refused, so
 * no other app's server can pass one on to play as someone.
 */
export class Orkult {
  private readonly remembered = new Map<string, Remembered>();
  private readonly api: string;
  private readonly cardUrl: string;

  constructor(api: string, cardUrl: string) {
    this.api = api;
    this.cardUrl = cardUrl;
  }

  /** The player and their friends, or null when Orkult does not take the token or it is another app's. */
  async seatOf(token: string): Promise<Seat | null> {
    const known = this.remembered.get(token);
    if (known && known.until > Date.now()) return known.seat;
    const [app, viewer, friends] = await Promise.all([
      this.get(token, 'app'),
      this.get(token, 'people/@viewer/@self'),
      this.get(token, 'people/@viewer/@friends'),
    ]);
    const [player] = playersIn(viewer);
    if (!this.isThisApp(app) || !player) return null;
    const seat = {
      player,
      friends: new Map(playersIn(friends).map((friend) => [friend.userId, friend])),
    };
    this.remember(token, seat);
    return seat;
  }

  /**
   * Whether the token is of an app with this card. What comes after "?" only says whose copy of
   * the card it is: the site serves the same app for them all.
   */
  private isThisApp(answer: unknown): boolean {
    const card = (answer as { entry?: { cardUrl?: unknown } } | null)?.entry?.cardUrl;
    return typeof card === 'string' && card.split('?')[0] === this.cardUrl;
  }

  private async get(token: string, path: string): Promise<unknown> {
    const response = await fetch(`${this.api}/${path}`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(WAIT_MS),
    });
    if (response.status === 401 || response.status === 403) return null;
    if (!response.ok) throw new Error(`Orkult answered ${response.status}`);
    return response.json();
  }

  private remember(token: string, seat: Seat): void {
    if (this.remembered.size >= MOST_REMEMBERED) {
      const oldest = this.remembered.keys().next().value;
      if (oldest !== undefined) this.remembered.delete(oldest);
    }
    this.remembered.set(token, { seat, until: Date.now() + REMEMBER_MS });
  }
}

/** The people of an answer of Orkult's REST API, with only what the game uses. */
function playersIn(answer: unknown): Player[] {
  const entry = (answer as { entry?: unknown } | null)?.entry;
  if (!Array.isArray(entry)) return [];
  return entry.map((person: { userId?: unknown; name?: unknown }) => ({
    userId: String(person.userId),
    name: String(person.name),
  }));
}
