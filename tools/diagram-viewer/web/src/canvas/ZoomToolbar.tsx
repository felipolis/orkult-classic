import { Maximize, Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';

interface ZoomToolbarProps {
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onActualSize: () => void;
  onFit: () => void;
}

/** Floating zoom controls, bottom left of the canvas. */
export function ZoomToolbar({ zoom, onZoomIn, onZoomOut, onActualSize, onFit }: ZoomToolbarProps) {
  return (
    <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white/95 p-1 shadow-lg backdrop-blur">
      <ToolButton label="Diminuir zoom (−)" onClick={onZoomOut}>
        <Minus size={16} />
      </ToolButton>
      <button
        type="button"
        title="Tamanho real (0)"
        onClick={onActualSize}
        className="h-8 min-w-16 rounded-lg px-2 text-[13px] font-medium text-slate-700 tabular-nums hover:bg-slate-100"
      >
        {Math.round(zoom * 100)}%
      </button>
      <ToolButton label="Aumentar zoom (+)" onClick={onZoomIn}>
        <Plus size={16} />
      </ToolButton>
      <span className="mx-1 h-5 w-px bg-slate-200" />
      <ToolButton label="Encaixar na tela (F)" onClick={onFit}>
        <Maximize size={15} />
      </ToolButton>
    </div>
  );
}

function ToolButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="grid size-8 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
    >
      {children}
    </button>
  );
}
