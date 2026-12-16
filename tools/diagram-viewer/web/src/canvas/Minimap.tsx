import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { visibleRect, type Size, type View } from './viewport.ts';

interface MinimapProps {
  svg: string;
  content: Size;
  view: View;
  screen: Size;
  /** Centre the screen on this point, in content coords. */
  onCentreAt: (point: { x: number; y: number }) => void;
}

const MAX_WIDTH = 216;
const MAX_HEIGHT = 156;

/** Thumbnail of the whole board with the visible area outlined; click or drag to move. */
export function Minimap({ svg, content, view, screen, onCentreAt }: MinimapProps) {
  const url = useObjectUrl(svg);
  const dragging = useRef(false);
  const scale = Math.min(MAX_WIDTH / content.width, MAX_HEIGHT / content.height);
  const width = content.width * scale;
  const height = content.height * scale;
  const visible = visibleRect(view, screen);

  const moveTo = (event: ReactPointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    onCentreAt({ x: (event.clientX - bounds.left) / scale, y: (event.clientY - bounds.top) / scale });
  };

  return (
    <div className="pointer-events-auto rounded-xl border border-slate-200 bg-white/95 p-2 shadow-lg backdrop-blur">
      <div
        className="relative cursor-pointer overflow-hidden rounded-md bg-slate-50"
        style={{ width, height }}
        onPointerDown={(event) => {
          event.stopPropagation();
          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          moveTo(event);
        }}
        onPointerMove={(event) => dragging.current && moveTo(event)}
        onPointerUp={() => (dragging.current = false)}
      >
        {url && <img src={url} alt="" draggable={false} className="pointer-events-none h-full w-full" />}
        <div
          className="pointer-events-none absolute rounded-[3px] border-2 border-accent bg-accent/10"
          style={{
            left: visible.x * scale,
            top: visible.y * scale,
            width: visible.width * scale,
            height: visible.height * scale,
          }}
        />
      </div>
    </div>
  );
}

function useObjectUrl(svg: string): string | null {
  const blob = useMemo(() => new Blob([svg], { type: 'image/svg+xml' }), [svg]);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}
