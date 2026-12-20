import { createServer, type Server } from 'node:http';
import { sampleFeeds } from './people.ts';

/** Perfil reads feeds from this computer only at the addresses its FEEDS_INSIDE_ADDRESSES lets through. */
const HOST = '127.0.0.1';
const PORT = 4798;

/**
 * Serves the sample feeds as RSS while the tool runs, so Perfil reads them as it reads any site.
 * Later readings, about once a day, find nothing here and keep what was read, as in 2008.
 */
export async function serveSampleFeeds(): Promise<{ address: string; close(): void }> {
  const server: Server = createServer((request, response) => {
    const feed = sampleFeeds.find(({ path }) => path === request.url);
    if (!feed) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': 'application/rss+xml; charset=utf-8' });
    response.end(rssOf(feed));
  });
  await new Promise<void>((resolve) => server.listen(PORT, HOST, resolve));
  return { address: `http://${HOST}:${PORT}`, close: () => server.close() };
}

function rssOf({ title, site, items }: (typeof sampleFeeds)[number]): string {
  const entries = items.map(
    (item) => `<item><title>${escapeXml(item.title)}</title>
      <link>${site}${encodeURIComponent(item.title.toLowerCase().replaceAll(' ', '-'))}</link>
      <pubDate>${new Date(item.date).toUTCString()}</pubDate></item>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>${escapeXml(title)}</title><link>${site}</link>
${entries.join('\n')}
</channel></rss>`;
}

function escapeXml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll("'", '&apos;');
}
