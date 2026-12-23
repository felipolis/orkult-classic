import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

/** What the fake Nominatim answers for an address: a point, nothing, or a refusal. */
export type MapAnswer = { lat: number; lon: number } | 'nothing' | 'refused' | 'broken';

/** A small Nominatim, so no test asks the real one. It finds only the places it is told of. */
export async function startNominatim() {
  const places = new Map<string, MapAnswer>();
  const asked: { q: string; country: string | null; userAgent: string }[] = [];
  const server = createServer((request, response) => {
    const { searchParams } = new URL(request.url ?? '/', 'http://nominatim');
    const q = searchParams.get('q') ?? '';
    asked.push({
      q,
      country: searchParams.get('countrycodes'),
      userAgent: request.headers['user-agent'] ?? '',
    });
    const answer = places.get(q) ?? 'nothing';
    if (answer === 'refused' || answer === 'broken') {
      response.writeHead(answer === 'refused' ? 403 : 500).end();
      return;
    }
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end(
      JSON.stringify(
        answer === 'nothing' ? [] : [{ lat: String(answer.lat), lon: String(answer.lon) }],
      ),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    places,
    asked,
    async stop(): Promise<void> {
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
