import { lookup as lookupAddress } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { readSettings } from '@orkult/service-kit';
import { Agent, fetch } from 'undici';
import { z } from 'zod';
import { type ReadFeed, readFeed } from './feed-parser.js';
import { FeedProblem } from './feed-problem.js';

/** A site that sends more than this is not sending a feed someone reads on a profile. */
const MOST_BYTES = 1024 * 1024;
const WAIT_MS = 8_000;
const MOST_REDIRECTS = 3;
const WEB_PORTS = new Set(['', '80', '443']);

/**
 * Addresses no one outside may reach: the machine itself, the private networks, and the ranges
 * kept for tests and the future. A feed is an address someone typed, so Perfil never goes there.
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

/** Reads feeds from the web, and from nothing inside the network the services run in. */
@Injectable()
export class FeedFetcher implements OnApplicationShutdown {
  /**
   * Addresses inside that may still be read, each a host with its port: the test's own server,
   * the sample feeds on a computer. Any other port of those hosts stays closed.
   */
  private readonly allowedInside = new Set(
    readSettings({ FEEDS_INSIDE_ADDRESSES: z.string().default('') })
      .FEEDS_INSIDE_ADDRESSES.split(',')
      .map((address) => address.trim().toLowerCase())
      .filter(Boolean),
  );
  /** Their names, which the lookup lets through: every address was checked by port before. */
  private readonly allowedNames = new Set(
    [...this.allowedInside].map((address) => new URL(`http://${address}`).hostname),
  );
  private readonly agent = new Agent({
    connect: { lookup: this.lookup(), timeout: WAIT_MS },
    headersTimeout: WAIT_MS,
    bodyTimeout: WAIT_MS,
  });

  /** The address as typed, checked before anything is fetched. */
  check(typed: string): URL {
    const url = URL.parse(typed.trim());
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new FeedProblem('invalid');
    }
    const allowed = this.allowedInside.has(url.host);
    if (!WEB_PORTS.has(url.port) && !allowed) throw new FeedProblem('invalid');
    const address = url.hostname.replace(/^\[|\]$/g, '');
    if (isIP(address) && isInside(address) && !allowed) throw new FeedProblem('invalid');
    url.hash = '';
    return url;
  }

  async read(url: URL): Promise<ReadFeed> {
    let xml: string;
    try {
      xml = await this.download(url);
    } catch (error) {
      throw problemOf(error);
    }
    return readFeed(xml, url);
  }

  private async download(first: URL): Promise<string> {
    const signal = AbortSignal.timeout(WAIT_MS);
    let url = first;
    for (let redirects = 0; ; redirects++) {
      const response = await fetch(url, {
        dispatcher: this.agent,
        redirect: 'manual',
        signal,
        headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' },
      });
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        if (redirects === MOST_REDIRECTS) throw new FeedProblem('unreachable');
        url = this.check(new URL(location, url).href);
        continue;
      }
      if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw new FeedProblem('unreachable');
      }
      const bytes = await readAtMost(response.body);
      return decode(bytes, response.headers.get('content-type'));
    }
  }

  /** Every connection asks here, redirects included, so no name can point inside. */
  private lookup(): LookupFunction {
    return (hostname, options, callback) => {
      lookupAddress(hostname, { ...options, all: true }, (error, found) => {
        if (error) return callback(error, '', 0);
        const open = this.allowedNames.has(hostname.toLowerCase());
        if (!open && found.some(({ address }) => isInside(address))) {
          return callback(new FeedProblem('invalid'), '', 0);
        }
        if (options.all) return (callback as AllCallback)(null, found);
        const [chosen] = found;
        if (!chosen) return callback(new FeedProblem('unreachable'), '', 0);
        callback(null, chosen.address, chosen.family);
      });
    };
  }

  async onApplicationShutdown(): Promise<void> {
    await this.agent.close();
  }
}

/** fetch wraps what the lookup refused; anything else that went wrong is an unreachable site. */
function problemOf(error: unknown): FeedProblem {
  if (error instanceof FeedProblem) return error;
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof FeedProblem ? cause : new FeedProblem('unreachable');
}

type AllCallback = (error: null, found: { address: string; family: number }[]) => void;

async function readAtMost(body: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of body) {
    size += part.byteLength;
    // Leaving the loop cancels the rest of the answer.
    if (size > MOST_BYTES) throw new FeedProblem('unreachable');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/** The charset of the answer, else the one the XML declares, else UTF-8. */
function decode(bytes: Uint8Array, contentType: string | null): string {
  const declared =
    /charset=["']?([\w-]+)/i.exec(contentType ?? '')?.[1] ??
    /^<\?xml[^>]*encoding=["']([\w-]+)["']/i.exec(
      new TextDecoder('latin1').decode(bytes.subarray(0, 200)),
    )?.[1];
  try {
    return new TextDecoder(declared ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}
