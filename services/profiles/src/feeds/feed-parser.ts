import { XMLParser } from 'fast-xml-parser';
import { FeedProblem } from './feed-problem.js';

const MOST_TITLE = 300;
/** Read of a title, tags and all: a feed of 1 MB may be one title. */
const MOST_READ = 5_000;
const MOST_FEED_TITLE = 100;
const MOST_KEY = 500;
/** Items taken from one reading; the feed page shows the newest of them. */
const MOST_ITEMS = 20;

type ReadItem = { key: string; title: string; link: string; publishedAt: Date | null };
export type ReadFeed = { title: string; site: string; items: ReadItem[] };

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  parseTagValue: false,
  htmlEntities: true,
  isArray: (name) => name === 'item' || name === 'entry' || name === 'link',
  // A feed has no business declaring entities; a few are let through, and never grow far.
  processEntities: { maxEntityCount: 20, maxTotalExpansions: 1_000, maxExpandedLength: 20_000 },
});

type Node = Record<string, unknown>;

/** RSS 2.0, RSS 1.0 (RDF) or Atom, the kinds the Help of 2008 names. */
export function readFeed(xml: string, url: URL): ReadFeed {
  let document: Node;
  try {
    document = parser.parse(xml) as Node;
  } catch {
    throw new FeedProblem('noContent');
  }
  const rss = node(document.rss);
  const rdf = node(document.RDF);
  const atom = node(document.feed);
  const channel = node(rss?.channel) ?? node(rdf?.channel);

  if (channel) {
    const entries = list(channel.item ?? rdf?.item);
    return {
      title: titleOf(channel.title, MOST_FEED_TITLE) || url.hostname,
      site: linkOf(channel.link, url),
      items: entries.slice(0, MOST_ITEMS).flatMap((entry) =>
        itemOf(entry, url, {
          id: text(entry.guid),
          date: text(entry.pubDate) || text(entry.date),
        }),
      ),
    };
  }
  if (atom) {
    return {
      title: titleOf(atom.title, MOST_FEED_TITLE) || url.hostname,
      site: linkOf(atom.link, url),
      items: list(atom.entry)
        .slice(0, MOST_ITEMS)
        .flatMap((entry) =>
          itemOf(entry, url, {
            id: text(entry.id),
            date: text(entry.published) || text(entry.updated),
          }),
        ),
    };
  }
  throw new FeedProblem('noContent');
}

function itemOf(entry: Node, url: URL, { id, date }: { id: string; date: string }): ReadItem | [] {
  const link = linkOf(entry.link, url);
  const title = titleOf(entry.title, MOST_TITLE) || link;
  if (!title) return [];
  const time = Date.parse(date);
  return {
    key: (id || link || title).replaceAll('\0', '').slice(0, MOST_KEY),
    title,
    link,
    publishedAt: Number.isNaN(time) ? null : new Date(time),
  };
}

function node(value: unknown): Node | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Node) : undefined;
}

function list(value: unknown): Node[] {
  return Array.isArray(value)
    ? value.flatMap((each): Node[] => {
        const element = node(each);
        return element ? [element] : [];
      })
    : [];
}

/** The text of an element, with or without attributes. */
function text(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim();
  const element = node(value);
  return element ? text(element['#text']) : '';
}

/** Titles may carry HTML (Atom's type="html"); only the words are kept. */
function titleOf(value: unknown, most: number): string {
  return text(value)
    .slice(0, MOST_READ)
    .replace(/<[^<>]*>/g, ' ')
    .replaceAll('\0', '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, most);
}

/**
 * RSS writes the link as text, Atom as href; both may sit next to other links (atom:link
 * rel="self" inside RSS). The page the item is about wins; only http addresses are kept.
 */
function linkOf(value: unknown, base: URL): string {
  const links = Array.isArray(value) ? value : value === undefined ? [] : [value];
  const page = links.find((each) => {
    const rel = node(each)?.['@rel'];
    return rel === undefined || rel === 'alternate';
  });
  const href = text(node(page)?.['@href']) || text(page);
  const url = href ? URL.parse(href, base) : null;
  return url && ['http:', 'https:'].includes(url.protocol) ? url.href : '';
}
