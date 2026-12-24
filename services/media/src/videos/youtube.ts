import { Injectable, Logger } from '@nestjs/common';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

/** Less than the five seconds the site waits for Mídia, so that it hears YouTube is away. */
const WAIT_MS = 3_000;
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be']);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11 characters of a video, from the addresses YouTube gives: watch, youtu.be and embed. */
export function youtubeIdOf(typed: string): string | undefined {
  const url = URL.parse(typed.trim());
  if (!url || !['http:', 'https:'].includes(url.protocol) || !HOSTS.has(url.hostname)) {
    return undefined;
  }
  const id =
    url.hostname === 'youtu.be'
      ? url.pathname.slice(1)
      : url.pathname === '/watch'
        ? url.searchParams.get('v')
        : /^\/(?:embed|v)\/([^/]+)$/.exec(url.pathname)?.[1];
  return id && VIDEO_ID.test(id) ? id : undefined;
}

/** What YouTube says of a video, through oEmbed: its title, or that it cannot be shown here. */
@Injectable()
export class YouTube {
  private readonly logger = new Logger(YouTube.name);
  /** A local stand-in in the tests: Mídia never goes elsewhere with it. */
  private readonly oembed = readSettings({
    YOUTUBE_OEMBED_URL: z.url({ protocol: /^https?$/ }).default('https://www.youtube.com/oembed'),
  }).YOUTUBE_OEMBED_URL;

  /** Undefined when YouTube does not know it, or its owner forbids embedding it. */
  async titleOf(youtubeId: string): Promise<string | undefined> {
    const asked = new URL(this.oembed);
    asked.searchParams.set('url', `https://www.youtube.com/watch?v=${youtubeId}`);
    asked.searchParams.set('format', 'json');
    const answer = await fetch(asked, {
      signal: AbortSignal.timeout(WAIT_MS),
      redirect: 'error',
    }).catch((error: unknown) => {
      this.logger.warn(`YouTube did not answer: ${error}`);
      throw new YouTubeAway();
    });
    if (answer.status === 404 || answer.status === 401 || answer.status === 403) return undefined;
    if (!answer.ok) throw new YouTubeAway();
    const { title } = z.object({ title: z.string() }).parse(await answer.json());
    return title.trim() || youtubeId;
  }
}

/** YouTube could not be asked now: nothing is added, and the site says to try again later. */
export class YouTubeAway extends Error {}
