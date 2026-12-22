import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { MAX_APP_DESCRIPTION, MAX_APP_TITLE } from '@orkult/contracts/app-rules';
import { OutsideFetcher, Refused, readSettings } from '@orkult/service-kit';
import { XMLParser } from 'fast-xml-parser';
import { z } from 'zod';
import type { ReadCard } from './app-row.js';

/** A card is a few lines of XML; more is not a card. */
const MOST_BYTES = 64 * 1024;
const WAIT_MS = 8_000;
const MOST_AUTHOR = 100;

export type CardProblem = 'unreachable' | 'invalid';

/** The feature of a card that names its developer in Orkult, by the id of their account. */
export const DEVELOPER_FEATURE = 'orkult.developer';

/** A card as read: what it says of the app, and whom it names as its developer. */
export type SentCard = { card: ReadCard; developerId: string };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  parseTagValue: false,
  isArray: (name) => ['Content', 'Require', 'Optional', 'Param'].includes(name),
  // A card has no business declaring entities; a few are let through, and never grow far.
  processEntities: { maxEntityCount: 20, maxTotalExpansions: 1_000, maxExpandedLength: 20_000 },
});

/**
 * Reads the XML card of an app, a gadget of OpenSocial 0.8, from its developer's site. Each view
 * is an address on that same site ("type=url"): the app runs there, never on Orkult's pages,
 * and its pictures come from there too. The card names its developer, so only someone who can
 * change it on its site sends it:
 *
 *   <Optional feature="orkult.developer"><Param name="id">1390533383805600519</Param></Optional>
 */
@Injectable()
export class CardReader implements OnApplicationShutdown {
  /** Marble Jar's apps on a developer's computer: the only sites read without HTTPS. */
  private readonly cardHosts = readSettings({ CARD_HOSTS: z.string().default('') }).CARD_HOSTS;
  private readonly plainHosts = new Set(
    this.cardHosts
      .split(',')
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
  private readonly web = new OutsideFetcher({
    insideAddresses: this.cardHosts,
    mostBytes: MOST_BYTES,
    waitMs: WAIT_MS,
    accept: 'application/xml, text/xml',
    // A redirect too: a card is never read from a plain site that was not typed as allowed.
    accepts: (url) => url.protocol === 'https:' || this.plainHosts.has(url.host),
  });

  /**
   * The address as typed, or null when Orkult never reads cards from there. An app runs inside
   * Orkult's pages, so its site, where all of it is, must be HTTPS.
   */
  address(typed: string): URL | null {
    try {
      return this.web.check(typed);
    } catch {
      return null;
    }
  }

  async read(url: URL): Promise<SentCard | CardProblem> {
    let xml: string;
    try {
      const { bytes } = await this.web.read(url);
      xml = new TextDecoder('utf-8').decode(bytes);
    } catch (error) {
      return error instanceof Refused && error.kind === 'invalid' ? 'invalid' : 'unreachable';
    }
    return readCard(xml, url);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.web.close();
  }
}

type Node = Record<string, unknown>;

export function readCard(xml: string, url: URL): SentCard | 'invalid' {
  let document: Node;
  try {
    document = parser.parse(xml) as Node;
  } catch {
    return 'invalid';
  }
  const module = node(document.Module);
  const prefs = node(module?.ModulePrefs);
  if (!module || !prefs) return 'invalid';
  const features = list(prefs.Require).map((require) => text(require['@feature']));
  if (!features.some((feature) => /^opensocial-0\.\d+$/.test(feature))) return 'invalid';

  const views = new Map<string, string>();
  for (const content of list(module.Content)) {
    if (text(content['@type']) !== 'url') continue;
    const href = onSite(text(content['@href']), url);
    if (!href) return 'invalid';
    for (const view of text(content['@view']).split(',')) views.set(view.trim(), href);
  }
  const title = clean(text(prefs['@title']));
  const canvasUrl = views.get('canvas');
  if (!title || title.length > MAX_APP_TITLE || !canvasUrl) return 'invalid';

  const picture = (value: unknown) => (text(value) ? onSite(text(value), url) : '');
  const thumbnailUrl = picture(prefs['@thumbnail']);
  const screenshotUrl = picture(prefs['@screenshot']);
  if (thumbnailUrl === null || screenshotUrl === null) return 'invalid';

  return {
    card: {
      title,
      author: clean(text(prefs['@author'])).slice(0, MOST_AUTHOR),
      description: clean(text(prefs['@description'])).slice(0, MAX_APP_DESCRIPTION),
      thumbnailUrl,
      screenshotUrl,
      canvasUrl,
      profileUrl: views.get('profile') ?? '',
    },
    developerId: developerOf(prefs),
  };
}

/** The id the card gives as its developer's, or "" when it gives none. */
function developerOf(prefs: Node): string {
  const named = [...list(prefs.Optional), ...list(prefs.Require)].find(
    (feature) => text(feature['@feature']) === DEVELOPER_FEATURE,
  );
  const id = list(named?.Param).find((param) => text(param['@name']) === 'id');
  const value = clean(text(id?.['#text']));
  return /^\d{1,20}$/.test(value) ? value : '';
}

/** An address on the card's own site, made whole; null for anywhere else. */
function onSite(typed: string, card: URL): string | null {
  const url = URL.parse(typed, card);
  if (!url || url.origin !== card.origin || url.username || url.password) return null;
  return url.href;
}

function clean(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function node(value: unknown): Node | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Node) : undefined;
}

function list(value: unknown): Node[] {
  return (Array.isArray(value) ? value : []).flatMap((item) => {
    const found = node(item);
    return found ? [found] : [];
  });
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
