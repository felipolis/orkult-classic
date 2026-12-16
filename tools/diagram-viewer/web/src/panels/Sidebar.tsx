import { FileText, Layers } from 'lucide-react';
import { ROOT_BOARD, type DiagramStatus, type DiagramSummary } from '../../../shared/protocol.ts';
import type { Connection } from '../data/diagrams.ts';
import type { Place } from '../data/location.ts';

interface SidebarProps {
  diagrams: DiagramSummary[];
  connection: Connection;
  place: Place;
  onNavigate: (place: Place) => void;
}

export function Sidebar({ diagrams, connection, place, onNavigate }: SidebarProps) {
  const groups = groupBy(diagrams, (diagram) => diagram.group);

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
      <header className="flex h-14 items-center gap-2.5 border-b border-slate-100 px-4">
        <div className="grid size-7 place-items-center rounded-lg bg-slate-900 text-[13px] font-semibold text-white">O</div>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-slate-900">Orkult</p>
          <p className="text-[11px] text-slate-500">Diagramas</p>
        </div>
        <ConnectionPill connection={connection} />
      </header>

      <nav className="flex-1 overflow-y-auto px-2 py-3">
        {diagrams.length === 0 && (
          <p className="px-3 py-2 text-[13px] text-slate-500">
            {connection === 'live' ? 'Nenhum arquivo .d2 em docs/.' : 'Carregando…'}
          </p>
        )}
        {[...groups].map(([group, items]) => (
          <section key={group} className="mb-4">
            <h2 className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {group || 'docs'}
            </h2>
            {items.map((diagram) => {
              const open = diagram.id === place.diagramId;
              return (
                <div key={diagram.id}>
                  <button
                    type="button"
                    onClick={() => onNavigate({ diagramId: diagram.id, board: ROOT_BOARD })}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-[13.5px] ${
                      open ? 'bg-slate-100 font-medium text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <FileText size={15} className="shrink-0 text-slate-400" />
                    <span className="truncate">{diagram.title}</span>
                    <StatusDot status={diagram.status} />
                  </button>
                  {open && diagram.boards.length > 1 && (
                    <ul className="mt-0.5 mb-1 ml-[22px] border-l border-slate-200 pl-2">
                      {diagram.boards.map((board) => (
                        <li key={board.file}>
                          <button
                            type="button"
                            onClick={() => onNavigate({ diagramId: diagram.id, board: board.file })}
                            className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-[13px] ${
                              board.file === place.board
                                ? 'bg-accent-soft font-medium text-accent'
                                : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                            }`}
                          >
                            <Layers size={13} className="shrink-0 opacity-70" />
                            <span className="truncate">{board.name}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </nav>

      <footer className="grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-100 px-4 py-3 text-[11.5px] text-slate-500">
        <Shortcut keys="Ctrl K" label="Buscar" />
        <Shortcut keys="F" label="Encaixar" />
        <Shortcut keys="+ −" label="Zoom" />
        <Shortcut keys="0" label="100%" />
      </footer>
    </aside>
  );
}

function Shortcut({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <kbd className="rounded border border-slate-200 bg-slate-50 px-1 font-sans text-[10.5px] text-slate-600">{keys}</kbd>
      {label}
    </span>
  );
}

const STATUS_STYLE: Record<DiagramStatus, { className: string; label: string }> = {
  ok: { className: 'bg-emerald-500', label: 'Atualizado' },
  compiling: { className: 'animate-pulse bg-amber-400', label: 'Compilando' },
  error: { className: 'bg-red-500', label: 'Erro de compilação' },
};

function StatusDot({ status }: { status: DiagramStatus }) {
  const style = STATUS_STYLE[status];
  return <span title={style.label} className={`ml-auto size-1.5 shrink-0 rounded-full ${style.className}`} />;
}

const CONNECTION_STYLE: Record<Connection, { dot: string; label: string }> = {
  connecting: { dot: 'bg-amber-400', label: 'Conectando' },
  live: { dot: 'bg-emerald-500', label: 'Ao vivo' },
  offline: { dot: 'bg-red-500', label: 'Offline' },
};

function ConnectionPill({ connection }: { connection: Connection }) {
  const style = CONNECTION_STYLE[connection];
  return (
    <span className="ml-auto flex items-center gap-1.5 rounded-full border border-slate-200 px-2 py-0.5 text-[11px] text-slate-600">
      <span className={`size-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
}
