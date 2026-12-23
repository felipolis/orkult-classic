import { once } from 'node:events';
import { createServer, type RequestListener, type Server } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import type { TLSSocket } from 'node:tls';
import { nameIn, readIdentity } from './identity.js';

/** The only way in from outside. */
const DOOR = 'envoy';

/**
 * An HTTP server that only Envoy may talk to: what comes with a request, such as the visitor's
 * address, is believed because Envoy wrote it. The piece itself may too, to see if it is well.
 */
export function createInsideServer(listener: RequestListener): Server {
  const identity = readIdentity();
  if (!identity) return createServer(listener);
  const { name, ca, cert, key } = identity;
  return createSecureServer({ ca, cert, key, requestCert: true }, (request, response) => {
    const caller = nameIn((request.socket as TLSSocket).getPeerCertificate());
    if (caller === DOOR || caller === name) return listener(request, response);
    response.writeHead(403).end();
  });
}

/**
 * The same pages for the piece itself, at an address nobody else reaches: after a form, Next.js
 * asks itself for the page that comes next, and has no certificate to show.
 */
export async function answerItself(
  listener: RequestListener,
): Promise<{ origin: string; server: Server }> {
  const server = createServer(listener).listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}
