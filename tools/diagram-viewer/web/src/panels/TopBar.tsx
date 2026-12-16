import { ChevronRight, Download, Search } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';

export interface Crumb {
  label: string;
  onClick: (() => void) | null;
}

interface TopBarProps {
  crumbs: Crumb[];
  canExport: boolean;
  onSearch: () => void;
  onExportSvg: () => void;
  onExportPng: () => void;
}

export function TopBar({ crumbs, canExport, onSearch, onExportSvg, onExportPng }: TopBarProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
      <nav aria-label="Caminho" className="flex min-w-0 items-center gap-1 text-sm">
        {crumbs.map((crumb, index) => (
          <Fragment key={index}>
            {index > 0 && <ChevronRight size={15} className="shrink-0 text-slate-300" />}
            {crumb.onClick ? (
              <button
                type="button"
                onClick={crumb.onClick}
                className="truncate rounded-md px-1.5 py-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                {crumb.label}
              </button>
            ) : (
              <span className="truncate px-1.5 py-1 font-medium text-slate-900">{crumb.label}</span>
            )}
          </Fragment>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onSearch}
          className="flex h-8 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[13px] text-slate-400 hover:border-slate-300 xl:w-56"
        >
          <Search size={14} />
          <span className="max-xl:sr-only">Buscar no diagrama</span>
          <kbd className="ml-auto rounded border border-slate-200 bg-white px-1 text-[10.5px] text-slate-500 max-xl:hidden">Ctrl K</kbd>
        </button>
        <BarButton disabled={!canExport} onClick={onExportSvg}>
          <Download size={14} /> SVG
        </BarButton>
        <BarButton disabled={!canExport} onClick={onExportPng}>
          <Download size={14} /> PNG
        </BarButton>
      </div>
    </header>
  );
}

function BarButton({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40"
    >
      {children}
    </button>
  );
}
