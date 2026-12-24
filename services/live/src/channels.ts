import { liveChannel } from '@orkult/contracts/live';
import { readIdentity } from '@orkult/identity';
import { createClient } from 'redis';

type Listener = (id: string, notice: string) => void;
type Channel = { listeners: Set<Listener>; subscribed: Promise<void> };

/**
 * One Redis connection listens for everyone connected to this copy of Tempo real: a channel is
 * subscribed while at least one of its person's pages is open here.
 */
export class Channels {
  private readonly channels = new Map<string, Channel>();
  private readonly reader;
  private readonly subscriber;

  constructor(url: string) {
    this.reader = createClient({
      url,
      disableOfflineQueue: true,
      socket: {
        ...readIdentity(),
        reconnectStrategy: (tries) => Math.min(tries * 100, 2_000),
      },
    });
    this.subscriber = this.reader.duplicate();
    for (const client of [this.reader, this.subscriber]) {
      client.on('error', (error: Error) => console.warn(`Redis: ${error.message || error.name}`));
    }
  }

  async connect(): Promise<void> {
    await Promise.all([this.reader.connect(), this.subscriber.connect()]);
  }

  close(): void {
    this.reader.destroy();
    this.subscriber.destroy();
  }

  /**
   * Starts telling the listener; resolves once Redis confirms, so nothing published after is
   * lost. A page that joins a channel already being subscribed waits for the same confirmation.
   */
  async listen(userId: string, listener: Listener): Promise<() => Promise<void>> {
    const name = liveChannel(userId);
    let channel = this.channels.get(name);
    if (!channel) {
      const created: Channel = {
        listeners: new Set(),
        subscribed: this.subscriber.subscribe(name, (message) => this.tell(name, message)),
      };
      // A subscription that failed is forgotten, so the next page tries it again.
      created.subscribed.catch(() => {
        if (this.channels.get(name) === created) this.channels.delete(name);
      });
      this.channels.set(name, created);
      channel = created;
    }
    channel.listeners.add(listener);
    const { listeners } = channel;
    const stop = async () => {
      listeners.delete(listener);
      if (listeners.size > 0 || this.channels.get(name) !== channel) return;
      this.channels.delete(name);
      await this.subscriber.unsubscribe(name).catch(() => {});
    };
    try {
      await channel.subscribed;
    } catch (error) {
      listeners.delete(listener);
      throw error;
    }
    return stop;
  }

  /** Redis's own clock: the stream ids come from it, so the places of pages must as well. */
  async now(): Promise<number> {
    const [seconds = '0', micro = '0'] = await this.reader.sendCommand<string[]>(['TIME']);
    return Number(seconds) * 1_000 + Math.floor(Number(micro) / 1_000);
  }

  /** What the stream still keeps, from the oldest. Nothing when the stream has expired. */
  async kept(userId: string): Promise<{ id: string; notice: string }[]> {
    const entries = await this.reader.xRange(liveChannel(userId), '-', '+');
    return (entries ?? []).map(({ id, message }) => ({ id, notice: message.notice ?? '' }));
  }

  private tell(channel: string, message: string): void {
    const space = message.indexOf(' ');
    if (space < 0) return;
    const id = message.slice(0, space);
    const notice = message.slice(space + 1);
    for (const listener of this.channels.get(channel)?.listeners ?? []) listener(id, notice);
  }
}
