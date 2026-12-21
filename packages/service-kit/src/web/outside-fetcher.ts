import { lookup as lookupAddress } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Agent, fetch } from 'undici';

const MOST_REDIRECTS = 3;
const WEB_PORTS = new Set(['', '80', '443']);

/** Why an address was not read: not one that may be read, or nothing usable came back. */
export class Refused extends Error {
  constructor(readonly kind: 'invalid' | 'unreachable') {
    super(kind);
  }
}

/**
 * Addresses no one outside may reach: the machine itself, the private networks, and the ranges
 * kept for tests and the future. An address someone typed is never gone to.
 */
const INSIDE = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
] as const) {
  INSIDE.addSubnet(address, prefix, 'ipv4');
}
for (const [address, prefix] of [
  // ::, ::1 and the old IPv4-compatible ::a.b.c.d.
  ['::', 96],
  // NAT64, Teredo and 6to4 carry an IPv4 address inside.
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['2001::', 32],
  ['2002::', 16],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  INSIDE.addSubnet(address, prefix, 'ipv6');
}

function isInside(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)?.[1];
  if (mapped) return INSIDE.check(mapped, 'ipv4');
  return INSIDE.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4');
}

export type OutsideFetcherOptions = {
  /**
   * Addresses inside that may still be read, each a host with its port, separated by commas: a
   * test's own server, the sample sites on a computer. Any other port of those hosts stays closed.
   */
  insideAddresses: string;
  /** Whoever sends more than this is not sending what was asked for. */
  mostBytes: number;
  waitMs: number;
  accept: string;
  /** What else an address must be, checked on the first one and on every redirect. */
  accepts?: (url: URL) => boolean;
};

/**
 * Reads addresses that people type, from the web and from nothing inside the network the
 * services run in: not by the address, not by a name that points inside, not by a redirect.
 */
export class OutsideFetcher {
  private readonly allowedInside: Set<string>;
  /** Their names, which the lookup lets through: every address was checked by port before. */
  private readonly allowedNames: Set<string>;
  private readonly agent: Agent;

  constructor(private readonly options: OutsideFetcherOptions) {
    this.allowedInside = new Set(
      options.insideAddresses
        .split(',')
        .map((address) => address.trim().toLowerCase())
        .filter(Boolean),
    );
    this.allowedNames = new Set(
      [...this.allowedInside].map((address) => new URL(`http://${address}`).hostname),
    );
    this.agent = new Agent({
      connect: { lookup: this.lookup(), timeout: options.waitMs },
      headersTimeout: options.waitMs,
      bodyTimeout: options.waitMs,
    });
  }

  /** The address as typed, checked before anything is fetched. */
  check(typed: string): URL {
    const url = URL.parse(typed.trim());
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Refused('invalid');
    }
    const allowed = this.allowedInside.has(url.host);
    if (!WEB_PORTS.has(url.port) && !allowed) throw new Refused('invalid');
    const address = url.hostname.replace(/^\[|\]$/g, '');
    if (isIP(address) && isInside(address) && !allowed) throw new Refused('invalid');
    if (this.options.accepts && !this.options.accepts(url)) throw new Refused('invalid');
    url.hash = '';
    return url;
  }

  /** What the address answers, following a few redirects, each checked like the first. */
  async read(first: URL): Promise<{ bytes: Uint8Array; contentType: string | null }> {
    try {
      const signal = AbortSignal.timeout(this.options.waitMs);
      let url = first;
      for (let redirects = 0; ; redirects++) {
        const response = await fetch(url, {
          dispatcher: this.agent,
          redirect: 'manual',
          signal,
          headers: { accept: this.options.accept },
        });
        const location = response.headers.get('location');
        if (response.status >= 300 && response.status < 400 && location) {
          await response.body?.cancel();
          if (redirects === MOST_REDIRECTS) throw new Refused('unreachable');
          url = this.check(new URL(location, url).href);
          continue;
        }
        if (!response.ok || !response.body) {
          await response.body?.cancel();
          throw new Refused('unreachable');
        }
        const bytes = await this.readAtMost(response.body);
        return { bytes, contentType: response.headers.get('content-type') };
      }
    } catch (error) {
      throw refusalOf(error);
    }
  }

  /** Every connection asks here, redirects included, so no name can point inside. */
  private lookup(): LookupFunction {
    return (hostname, options, callback) => {
      lookupAddress(hostname, { ...options, all: true }, (error, found) => {
        if (error) return callback(error, '', 0);
        const open = this.allowedNames.has(hostname.toLowerCase());
        if (!open && found.some(({ address }) => isInside(address))) {
          return callback(new Refused('invalid'), '', 0);
        }
        if (options.all) return (callback as AllCallback)(null, found);
        const [chosen] = found;
        if (!chosen) return callback(new Refused('unreachable'), '', 0);
        callback(null, chosen.address, chosen.family);
      });
    };
  }

  private async readAtMost(body: ReadableStream<Uint8Array>): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const part of body) {
      size += part.byteLength;
      // Leaving the loop cancels the rest of the answer.
      if (size > this.options.mostBytes) throw new Refused('unreachable');
      parts.push(part);
    }
    return Buffer.concat(parts);
  }

  async close(): Promise<void> {
    await this.agent.close();
  }
}

/** fetch wraps what the lookup refused; anything else that went wrong is an unreachable site. */
function refusalOf(error: unknown): Refused {
  if (error instanceof Refused) return error;
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Refused ? cause : new Refused('unreachable');
}

type AllCallback = (error: null, found: { address: string; family: number }[]) => void;
