import {
  useEffect,
  useLayoutEffect,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { boardSize, collectNodes, type BoardNode } from './board.ts';
import { wheelZoomFactor, zoomAt, type Rect, type Size, type View } from './viewport.ts';

export interface RenderedBoard {
  size: Size;
  nodes: BoardNode[];
  host: HTMLElement;
}

interface CanvasProps {
  svg: string | null;
  view: View;
  highlight: Rect | null;
  onViewChange: (update: (view: View) => View) => void;
  onScreenChange: (screen: Size) => void;
  onRendered: (board: RenderedBoard) => void;
  onFollowLink: (href: string) => void;
}

/** A click that moved more than this is a pan, not a click on a link. */
const DRAG_THRESHOLD = 4;
const DOT_SPACING = 22;

export function Canvas({ svg, view, highlight, onViewChange, onScreenChange, onRendered, onFollowLink }: CanvasProps) {
  const screenRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointerId: number; startX: number; startY: number; moved: boolean } | null>(null);

  // Report the visible area so the app can fit and draw the minimap.
  useLayoutEffect(() => {
    const element = screenRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      onScreenChange({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [onScreenChange]);

  // Inject the board and tell the app its size and searchable shapes.
  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // Never leave another board on screen while this one loads or has no render.
    host.innerHTML = svg ?? '';
    if (svg === null) return;
    const root = host.querySelector('svg');
    if (root) onRendered({ size: boardSize(root), nodes: collectNodes(root), host });
  }, [svg, onRendered]);

  // Wheel must be a non-passive listener to stop the page from scrolling.
  useEffect(() => {
    const element = screenRef.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const bounds = element.getBoundingClientRect();
      const point = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      onViewChange((current) => zoomAt(current, point, wheelZoomFactor(event)));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, [onViewChange]);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, moved: false };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    if (!state.moved && Math.hypot(event.clientX - state.startX, event.clientY - state.startY) < DRAG_THRESHOLD) return;
    if (!state.moved) {
      state.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    onViewChange((current) => ({ ...current, x: current.x + event.movementX, y: current.y + event.movementY }));
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    // Keep `moved` until the click event (fired right after) has been filtered.
    setTimeout(() => (drag.current = null));
  };

  // D2 links point at other boards ("feed.svg"); navigate inside the app instead.
  const onClick = (event: ReactMouseEvent<HTMLDivElement>) => {
    const link = (event.target as Element).closest('a');
    if (!link) return;
    event.preventDefault();
    if (drag.current?.moved) return;
    const href = link.getAttribute('href') ?? link.getAttribute('xlink:href');
    if (href) onFollowLink(href);
  };

  const spacing = dotSpacing(view.k);

  return (
    <div
      ref={screenRef}
      className="relative h-full w-full cursor-grab touch-none overflow-hidden bg-canvas select-none active:cursor-grabbing"
      style={{
        backgroundImage: 'radial-gradient(circle, var(--color-dot) 1px, transparent 1.2px)',
        backgroundSize: `${spacing}px ${spacing}px`,
        backgroundPosition: `${view.x}px ${view.y}px`,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onClick={onClick}
    >
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
      >
        <div ref={hostRef} className="diagram-host rounded-sm shadow-[0_1px_3px_rgb(15_23_42/0.08),0_8px_24px_rgb(15_23_42/0.06)]" />
        {highlight && (
          <div
            className="search-hit pointer-events-none absolute rounded-lg"
            style={{ left: highlight.x - 6, top: highlight.y - 6, width: highlight.width + 12, height: highlight.height + 12 }}
          />
        )}
      </div>
    </div>
  );
}

/** Dots follow the zoom, but double/halve so they never get too dense or too sparse. */
function dotSpacing(k: number): number {
  let spacing = DOT_SPACING * k;
  while (spacing < 12) spacing *= 2;
  while (spacing > 44) spacing /= 2;
  return spacing;
}
