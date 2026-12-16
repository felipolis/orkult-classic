import { CornerDownLeft, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { BoardNode } from '../canvas/board.ts';

interface SearchPaletteProps {
  nodes: BoardNode[];
  onPick: (node: BoardNode) => void;
  onClose: () => void;
}

const MAX_RESULTS = 60;

/** Ctrl+K palette over the shapes of the open board. */
export function SearchPalette({ nodes, onPick, onClose }: SearchPaletteProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const needle = fold(query.trim());
    const matches = needle ? nodes.filter((node) => fold(node.label).includes(needle)) : nodes;
    return matches.slice(0, MAX_RESULTS);
  }, [nodes, query]);

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current + step + results.length) % Math.max(results.length, 1));
    } else if (event.key === 'Enter' && results[active]) {
      onPick(results[active]);
    } else if (event.key === 'Escape') {
      onClose();
    }
  };

  return (
    <div className="absolute inset-0 z-30 flex justify-center bg-slate-900/15 pt-[12vh] backdrop-blur-[2px]" onPointerDown={onClose}>
      <div
        className="flex h-fit max-h-[60vh] w-[560px] max-w-[calc(100%-2rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <label className="flex items-center gap-3 border-b border-slate-100 px-4">
          <Search size={18} className="shrink-0 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Buscar caixa neste diagrama…"
            className="h-13 w-full bg-transparent text-[15px] text-slate-900 outline-none placeholder:text-slate-400"
          />
          <kbd className="rounded-md border border-slate-200 px-1.5 py-0.5 text-[11px] text-slate-500">Esc</kbd>
        </label>
        {results.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Nada encontrado para “{query}”.</p>
        ) : (
          <ul ref={listRef} className="overflow-y-auto p-1.5">
            {results.map((node, index) => (
              <li key={index}>
                <button
                  type="button"
                  data-active={index === active}
                  onPointerMove={() => setActive(index)}
                  onClick={() => onPick(node)}
                  className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-700 data-[active=true]:bg-accent-soft data-[active=true]:text-slate-900"
                >
                  <span className="truncate">{node.label}</span>
                  {index === active && <CornerDownLeft size={14} className="shrink-0 text-accent" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Case- and accent-insensitive comparison ("Visão" matches "visao"). */
function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}
