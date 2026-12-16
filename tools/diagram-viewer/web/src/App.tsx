import { useCallback, useEffect, useRef, useState } from 'react';
import { ROOT_BOARD, type BoardSummary } from '../../shared/protocol.ts';
import { Canvas, type RenderedBoard } from './canvas/Canvas.tsx';
import { Minimap } from './canvas/Minimap.tsx';
import { ZoomToolbar } from './canvas/ZoomToolbar.tsx';
import { contentRect, parseDiagramLink, resolveBoardLink, type BoardNode } from './canvas/board.ts';
import { downloadPng, downloadSvg } from './canvas/export.ts';
import { centreOn, fitView, zoomAt, type Rect, type Size, type View } from './canvas/viewport.ts';
import { useBoardSvg, useDiagrams } from './data/diagrams.ts';
import { usePlace } from './data/location.ts';
import { ErrorBanner } from './panels/ErrorBanner.tsx';
import { SearchPalette } from './panels/SearchPalette.tsx';
import { Sidebar } from './panels/Sidebar.tsx';
import { TopBar, type Crumb } from './panels/TopBar.tsx';

const BUTTON_ZOOM_STEP = 1.25;
const HIGHLIGHT_MS = 2400;
/** A found shape is framed to take at most this share of the screen. */
const SEARCH_FRAME = 0.6;
/** Below this canvas width the minimap would cover the zoom controls. */
const MINIMAP_MIN_SCREEN = 640;

export function App() {
  const { diagrams, connection } = useDiagrams();
  const [place, navigate] = usePlace();
  const diagram = diagrams.find((item) => item.id === place.diagramId);
  const boardKey = `${place.diagramId}|${place.board}`;
  const svg = useBoardSvg(diagram, place.board);

  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [screen, setScreen] = useState<Size>({ width: 0, height: 0 });
  const [rendered, setRendered] = useState<(RenderedBoard & { key: string }) | null>(null);
  const [highlight, setHighlight] = useState<Rect | null>(null);
  const [searching, setSearching] = useState(false);

  // Each board remembers where you left it; live reloads keep the current view.
  const savedViews = useRef(new Map<string, View>());
  const placedKey = useRef<string | null>(null);
  const keyRef = useRef(boardKey);
  keyRef.current = boardKey;

  // Open the first diagram when the URL names none (or one that no longer exists).
  useEffect(() => {
    if (diagrams.length > 0 && !diagram) navigate({ diagramId: diagrams[0].id, board: ROOT_BOARD });
  }, [diagrams, diagram, navigate]);

  // A layer that disappeared from the source sends you back to the overview.
  useEffect(() => {
    if (diagram?.status === 'ok' && !diagram.boards.some((board) => board.file === place.board)) {
      navigate({ diagramId: diagram.id, board: ROOT_BOARD });
    }
  }, [diagram, place.board, navigate]);

  const onRendered = useCallback((board: RenderedBoard) => setRendered({ ...board, key: keyRef.current }), []);

  // First render of a board (once the screen is measured): restore or fit.
  useEffect(() => {
    if (!rendered || screen.width === 0 || placedKey.current === rendered.key) return;
    placedKey.current = rendered.key;
    setView(savedViews.current.get(rendered.key) ?? fitView(rendered.size, screen));
    setHighlight(null);
  }, [rendered, screen]);

  useEffect(() => {
    if (rendered && placedKey.current === rendered.key) savedViews.current.set(rendered.key, view);
  }, [rendered, view]);

  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlight]);

  const updateView = useCallback((update: (current: View) => View) => setView(update), []);

  const zoomFromCentre = useCallback(
    (factor: (current: View) => number) =>
      setView((current) => zoomAt(current, { x: screen.width / 2, y: screen.height / 2 }, factor(current))),
    [screen],
  );

  const fit = useCallback(() => {
    if (rendered) setView(fitView(rendered.size, screen));
  }, [rendered, screen]);

  const zoomIn = useCallback(() => zoomFromCentre(() => BUTTON_ZOOM_STEP), [zoomFromCentre]);
  const zoomOut = useCallback(() => zoomFromCentre(() => 1 / BUTTON_ZOOM_STEP), [zoomFromCentre]);
  const actualSize = useCallback(() => zoomFromCentre((current) => 1 / current.k), [zoomFromCentre]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearching(true);
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const actions: Record<string, () => void> = { f: fit, F: fit, '0': actualSize, '+': zoomIn, '=': zoomIn, '-': zoomOut, '/': () => setSearching(true) };
      const action = actions[event.key];
      if (action) {
        event.preventDefault();
        action();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fit, actualSize, zoomIn, zoomOut]);

  const followLink = (href: string) => {
    const other = parseDiagramLink(href);
    if (other) {
      if (diagrams.some((item) => item.id === other.diagramId)) {
        navigate({ diagramId: other.diagramId, board: other.board ?? ROOT_BOARD });
      }
      return;
    }
    if (/^[a-z][a-z\d+.-]*:/i.test(href)) {
      window.open(href, '_blank', 'noopener');
      return;
    }
    const target = resolveBoardLink(place.board, href);
    if (diagram?.boards.some((board) => board.file === target)) navigate({ diagramId: diagram.id, board: target });
  };

  const pickNode = (node: BoardNode) => {
    setSearching(false);
    if (!rendered) return;
    const rect = contentRect(node.element, rendered.host, view.k);
    const k = Math.min(Math.max(view.k, 1), (screen.width * SEARCH_FRAME) / rect.width, (screen.height * SEARCH_FRAME) / rect.height);
    setView(centreOn(rect, screen, k));
    setHighlight(rect);
  };

  const boardName = diagram?.boards.find((board) => board.file === place.board)?.name;
  const exportName = [diagram?.title, place.board === ROOT_BOARD ? null : boardName].filter(Boolean).join(' - ');
  const shownRendered = rendered?.key === boardKey ? rendered : null;

  return (
    <div className="flex h-full overflow-hidden font-sans text-slate-900 antialiased">
      <Sidebar diagrams={diagrams} connection={connection} place={place} onNavigate={navigate} />
      <main className="flex min-w-0 flex-1 flex-col">
        <TopBar
          crumbs={breadcrumb(diagram?.title, place.board, diagram?.boards ?? [], (board) =>
            diagram ? navigate({ diagramId: diagram.id, board }) : undefined,
          )}
          canExport={svg !== null && shownRendered !== null}
          onSearch={() => setSearching(true)}
          onExportSvg={() => svg && downloadSvg(svg, exportName)}
          onExportPng={() => svg && shownRendered && void downloadPng(svg, shownRendered.size.width, shownRendered.size.height, exportName)}
        />
        <div className="relative min-h-0 flex-1">
          <Canvas
            svg={svg}
            view={view}
            highlight={highlight}
            onViewChange={updateView}
            onScreenChange={setScreen}
            onRendered={onRendered}
            onFollowLink={followLink}
          />

          <div className="pointer-events-none absolute inset-x-0 top-4 flex justify-center">
            {diagram?.status === 'error' && diagram.error && (
              <ErrorBanner message={diagram.error} hasFallback={diagram.boards.length > 0} />
            )}
          </div>

          {diagram?.status === 'compiling' && diagram.boards.length === 0 && (
            <p className="absolute inset-0 grid place-items-center text-sm text-slate-500">Compilando…</p>
          )}

          <div className="pointer-events-none absolute bottom-5 left-5">
            {shownRendered && (
              <ZoomToolbar zoom={view.k} onZoomIn={zoomIn} onZoomOut={zoomOut} onActualSize={actualSize} onFit={fit} />
            )}
          </div>

          {svg && shownRendered && screen.width >= MINIMAP_MIN_SCREEN && (
            <div className="pointer-events-none absolute right-5 bottom-5">
              <Minimap
                svg={svg}
                content={shownRendered.size}
                view={view}
                screen={screen}
                onCentreAt={(point) => setView((current) => centreOn({ ...point, width: 0, height: 0 }, screen, current.k))}
              />
            </div>
          )}

          {searching && shownRendered && (
            <SearchPalette nodes={shownRendered.nodes} onPick={pickNode} onClose={() => setSearching(false)} />
          )}
        </div>
      </main>
    </div>
  );
}

/** Diagram › layer › nested layer; every crumb but the last is clickable. */
function breadcrumb(
  title: string | undefined,
  board: string,
  boards: BoardSummary[],
  open: (board: string) => void,
): Crumb[] {
  if (!title) return [];
  const trail = [ROOT_BOARD];
  const segments = board.replace(/\.svg$/, '').split('/');
  if (board !== ROOT_BOARD) segments.forEach((_, index) => trail.push(`${segments.slice(0, index + 1).join('/')}.svg`));
  const known = trail.filter((file) => boards.some((item) => item.file === file));
  return known.map((file, index) => ({
    label: file === ROOT_BOARD ? title : (boards.find((item) => item.file === file)?.name.split(' › ').at(-1) ?? file),
    onClick: index < known.length - 1 ? () => open(file) : null,
  }));
}
