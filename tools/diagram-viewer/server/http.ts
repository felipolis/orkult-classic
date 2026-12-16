import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import type { DiagramsEvent } from '../shared/protocol.ts';
import { config } from './config.ts';
import type { DiagramRegistry } from './registry.ts';

const contentTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

/** Serves the API (`/api/*`) and the built web app on the same origin. */
export function createViewerServer(registry: DiagramRegistry) {
  return createServer((request, response) => {
    const url = new URL(request.url ?? '/', `http://${config.host}`);
    const route = routeFor(url.pathname);
    route(request, response, url, registry).catch((error: unknown) => {
      console.error(error);
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
}

type Handler = (
  request: IncomingMessage,
  response: ServerResponse,
  url: URL,
  registry: DiagramRegistry,
) => Promise<void>;

function routeFor(pathname: string): Handler {
  if (pathname === '/api/diagrams') return listDiagrams;
  if (pathname === '/api/board') return serveBoard;
  if (pathname === '/api/events') return streamEvents;
  if (pathname.startsWith('/api/')) return notFound;
  return serveWebApp;
}

const listDiagrams: Handler = async (_request, response, _url, registry) => {
  sendJson(response, registry.list());
};

const serveBoard: Handler = async (_request, response, url, registry) => {
  const svg = registry.board(url.searchParams.get('diagram') ?? '', url.searchParams.get('file') ?? '');
  if (svg === undefined) return respondNotFound(response);
  response.writeHead(200, { 'content-type': contentTypes['.svg'], 'cache-control': 'no-store' });
  response.end(svg);
};

/** Server-sent events: the full list on connect and after every change. */
const streamEvents: Handler = async (request, response, _url, registry) => {
  response.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-store',
    connection: 'keep-alive',
  });
  const send = (diagrams: DiagramsEvent['diagrams']) => {
    const event: DiagramsEvent = { diagrams };
    response.write(`data: ${JSON.stringify(event)}\n\n`);
  };
  send(registry.list());
  const unsubscribe = registry.subscribe(send);
  request.on('close', unsubscribe);
};

const serveWebApp: Handler = async (_request, response, url) => {
  const requested = normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, '');
  const filePath = join(config.webRoot, requested);
  const insideRoot = filePath === config.webRoot || filePath.startsWith(config.webRoot + sep);
  const target = insideRoot && extname(filePath) ? filePath : join(config.webRoot, 'index.html');

  try {
    const body = await readFile(target);
    response.writeHead(200, { 'content-type': contentTypes[extname(target)] ?? 'application/octet-stream' });
    response.end(body);
  } catch {
    if (target.endsWith('index.html')) {
      response.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Web app not built. Run "pnpm start" (it builds first).');
      return;
    }
    respondNotFound(response);
  }
};

const notFound: Handler = async (_request, response) => respondNotFound(response);

function respondNotFound(response: ServerResponse): void {
  response.writeHead(404);
  response.end();
}

function sendJson(response: ServerResponse, body: unknown): void {
  response.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  response.end(JSON.stringify(body));
}
