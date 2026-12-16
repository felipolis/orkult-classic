import { useCallback, useEffect, useState } from 'react';
import { ROOT_BOARD } from '../../../shared/protocol.ts';

export interface Place {
  diagramId: string | null;
  board: string;
}

/** The open diagram and board live in the URL hash, so reloads and links keep them. */
export function usePlace(): [Place, (next: Place) => void] {
  const [place, setPlace] = useState<Place>(readHash);

  useEffect(() => {
    const onHashChange = () => setPlace(readHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: Place) => {
    const params = new URLSearchParams();
    if (next.diagramId) params.set('d', next.diagramId);
    if (next.board !== ROOT_BOARD) params.set('b', next.board);
    window.location.hash = params.toString();
  }, []);

  return [place, navigate];
}

function readHash(): Place {
  const params = new URLSearchParams(window.location.hash.slice(1));
  return { diagramId: params.get('d'), board: params.get('b') ?? ROOT_BOARD };
}
