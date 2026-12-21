import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { OutsideFetcher, Refused, readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import { type ReadFeed, readFeed } from './feed-parser.js';
import { FeedProblem } from './feed-problem.js';

/** A site that sends more than this is not sending a feed someone reads on a profile. */
const MOST_BYTES = 1024 * 1024;
const WAIT_MS = 8_000;

/** Reads feeds from the web, and from nothing inside the network the services run in. */
@Injectable()
export class FeedFetcher implements OnApplicationShutdown {
  private readonly web = new OutsideFetcher({
    insideAddresses: readSettings({ FEEDS_INSIDE_ADDRESSES: z.string().default('') })
      .FEEDS_INSIDE_ADDRESSES,
    mostBytes: MOST_BYTES,
    waitMs: WAIT_MS,
    accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml',
  });

  /** The address as typed, checked before anything is fetched. */
  check(typed: string): URL {
    try {
      return this.web.check(typed);
    } catch (error) {
      throw problemOf(error);
    }
  }

  async read(url: URL): Promise<ReadFeed> {
    let answer: Awaited<ReturnType<OutsideFetcher['read']>>;
    try {
      answer = await this.web.read(url);
    } catch (error) {
      throw problemOf(error);
    }
    return readFeed(decode(answer.bytes, answer.contentType), url);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.web.close();
  }
}

function problemOf(error: unknown): FeedProblem {
  return new FeedProblem(error instanceof Refused ? error.kind : 'unreachable');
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
