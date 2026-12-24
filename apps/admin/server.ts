// Starts the panel as built by "next build" or, with --dev, straight from the source, as "next dev"
// does: over HTTPS where the services speak encrypted, so that only Envoy may ask it for pages.
import { answerItself, createInsideServer, readListenAddress } from '@orkult/identity';
import next from 'next';

const { host, port } = readListenAddress('HTTP_ADDRESS');
const site = next({ dev: process.argv.includes('--dev'), hostname: host, port });
await site.prepare();
const pages = site.getRequestHandler();
const itself = await answerItself(pages);
// Where "next start" too says that Next.js finds itself.
process.env.__NEXT_PRIVATE_ORIGIN = itself.origin;
const server = createInsideServer(pages);
server.listen({ host, port });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    itself.server.close();
    server.close(() => process.exit());
    server.closeIdleConnections();
  });
}
