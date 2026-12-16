import { useEffect, useState } from 'react';
import type { DiagramsEvent, DiagramSummary } from '../../../shared/protocol.ts';

export type Connection = 'connecting' | 'live' | 'offline';

/** Live list of diagrams, pushed by the server whenever a .d2 file changes. */
export function useDiagrams(): { diagrams: DiagramSummary[]; connection: Connection } {
  const [diagrams, setDiagrams] = useState<DiagramSummary[]>([]);
  const [connection, setConnection] = useState<Connection>('connecting');

  useEffect(() => {
    // EventSource reconnects by itself; we only mirror its state.
    const source = new EventSource('/api/events');
    source.onopen = () => setConnection('live');
    source.onerror = () => setConnection('offline');
    source.onmessage = (message: MessageEvent<string>) => {
      const event = JSON.parse(message.data) as DiagramsEvent;
      setDiagrams(event.diagrams);
      setConnection('live');
    };
    return () => source.close();
  }, []);

  return { diagrams, connection };
}

/** SVG markup of one board; refetched when the diagram's revision changes. */
export function useBoardSvg(diagram: DiagramSummary | undefined, file: string): string | null {
  const [svg, setSvg] = useState<{ board: string; markup: string } | null>(null);
  const id = diagram?.id;
  const revision = diagram?.revision ?? 0;
  const exists = diagram?.boards.some((b) => b.file === file) ?? false;
  const board = `${id}|${file}`;

  useEffect(() => {
    if (!id || revision === 0 || !exists) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ diagram: id, file });
    fetch(`/api/board?${query}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.text() : Promise.reject(new Error(String(response.status)))))
      .then((markup) => setSvg({ board: `${id}|${file}`, markup }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.error(error);
      });
    return () => controller.abort();
  }, [id, file, revision, exists]);

  // While a new revision loads, keep showing the previous render of the same board.
  return svg?.board === board ? svg.markup : null;
}
