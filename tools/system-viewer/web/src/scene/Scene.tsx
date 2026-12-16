// The canvas: SVG map underneath, WebGL packets on top, one camera for both.
import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { Layout, Rect } from '../layout/layout.ts';
import { unionRect } from '../layout/layout.ts';
import { allLinks } from '../model.ts';
import { player, usePlayer } from '../playback/player.ts';
import { travelProgress } from '../playback/schedule.ts';
import { theme as currentTheme, useTheme } from '../ui/themeStore.ts';
import type { Camera } from './camera.ts';
import { pointAt } from './geometry.ts';
import type { PacketLayer } from './packets.ts';
import { linksFor, type MapState, SvgMap } from './SvgMap.tsx';

export function Scene({ camera }: { camera: Camera }) {
  const p = usePlayer();
  const theme = useTheme();
  const layout = p.layout;
  const hostRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const glRef = useRef<HTMLDivElement>(null);

  // ── camera → DOM, without React ──
  useEffect(() => {
    const host = hostRef.current;
    const world = worldRef.current;
    if (!host || !world) return;
    const apply = () => {
      world.setAttribute('transform', `translate(${camera.x},${camera.y}) scale(${camera.k})`);
      const grid = 36 * camera.k;
      host.style.backgroundSize = `${grid}px ${grid}px, 100% 100%`;
      host.style.backgroundPosition = `${camera.x}px ${camera.y}px, 0 0`;
    };
    apply();
    // The narration floats over the bottom of the stage; frame things above it.
    const foot = host.parentElement?.querySelector<HTMLElement>('.dock') ?? null;
    const measure = () => {
      camera.resize(host.clientWidth, host.clientHeight);
      camera.setInsetBottom(foot ? foot.offsetHeight + 24 : 0);
    };
    const resize = new ResizeObserver(measure);
    resize.observe(host);
    if (foot) resize.observe(foot);
    measure();
    const off = camera.onChange(apply);
    return () => {
      off();
      resize.disconnect();
    };
  }, [camera]);

  // ── WebGL packets, driven by the player clock ──
  // PixiJS loads as its own chunk, so the map shows before WebGL is ready.
  useEffect(() => {
    const host = glRef.current;
    if (!host) return;
    let layer: PacketLayer | null = null;
    let cancelled = false;
    void import('./packets.ts').then(({ PacketLayer: Layer }) => {
      if (cancelled) return;
      layer = new Layer(camera);
      void layer.mount(host);
    });
    const off = player.onFrame(() => {
      camera.step();
      const active = player.active();
      const now = player.layout;
      if (player.follow && player.mode === 'flow') followStory(camera, now, active);
      layer?.render(active, now, player.selectedStep, player.mode === 'live', currentTheme());
    });
    return () => {
      cancelled = true;
      off();
      layer?.destroy();
    };
  }, [camera]);

  // ── frame the flow when it changes, the whole system in live mode ──
  const flowNodes = useMemo(() => {
    if (p.mode !== 'flow' || !p.schedule) return null;
    const ids = new Set<string>();
    for (const step of p.schedule.flow.steps) {
      ids.add(step.from);
      ids.add(step.to);
    }
    return ids;
  }, [p.mode, p.schedule]);

  // A new picture starts framed at once; a new flow on the same picture glides there.
  const lastLayout = useRef<Layout | null>(null);
  useEffect(() => {
    const instant = lastLayout.current !== layout;
    lastLayout.current = layout;
    if (layout.kind === 'focus') camera.fit(layout.bounds, 56, 1.1, instant);
    else if (flowNodes) camera.fit(rectOf(layout, flowNodes), 120, 0.9, instant);
    else camera.fit(layout.bounds, 60, 1, instant);
  }, [flowNodes, layout, camera]);

  // ── what the map shows ──
  // The story reveals itself: before it starts every actor is shown; once it
  // runs, lines appear as packets first use them and pieces not reached yet wait faintly.
  const arrived = p.mode === 'flow' ? p.arrivedCount() : 0;
  const started = p.mode === 'flow' ? p.startedCount() : 0;
  const fresh = p.time === 0 && !p.playing;
  const busyKey = p.mode === 'flow' ? p.busyNodes().join(',') : '';
  const state: MapState = useMemo(() => {
    const busy = new Set(busyKey ? busyKey.split(',') : []);
    if (p.mode === 'flow' && p.schedule) {
      // Parallel branches start out of order, so filter by time, not by index.
      const shown = fresh ? p.schedule.steps : p.schedule.steps.filter((entry) => entry.start <= p.time);
      const steps = shown.map((entry) => ({
        from: entry.step.from,
        to: entry.step.to,
        kind: entry.step.kind,
        passed: entry.index < arrived,
      }));
      const reached = new Set(shown.flatMap((entry) => [entry.step.from, entry.step.to]));
      const later = new Set([...(flowNodes ?? [])].filter((id) => !reached.has(id)));
      return { lit: flowNodes ?? new Set(), later, busy, links: linksFor(steps), selected: p.selectedNode };
    }
    const links = new Map(
      allLinks.map(([a, b]) => [`${a}|${b}`, { a, b, kind: null }] as const),
    );
    return { lit: new Set<string>(), later: new Set<string>(), busy, links, selected: p.selectedNode };
  }, [p.mode, p.schedule, arrived, started, fresh, flowNodes, p.selectedNode, busyKey]);

  // ── pointer: drag to pan, wheel to zoom, click to select ──
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const onPointerDown = (event: React.PointerEvent) => {
    drag.current = { x: event.clientX, y: event.clientY, moved: false };
    (event.target as Element).setPointerCapture?.(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = event.clientX - d.x;
    const dy = event.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    d.x = event.clientX;
    d.y = event.clientY;
    player.setFollow(false);
    camera.pan(dx, dy);
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = host.getBoundingClientRect();
      player.setFollow(false);
      camera.zoomAt(event.clientX - box.left, event.clientY - box.top, Math.exp(-event.deltaY * 0.0015));
    };
    host.addEventListener('wheel', onWheel, { passive: false });
    return () => host.removeEventListener('wheel', onWheel);
  }, [camera]);

  const onSelectNode = useCallback(
    (id: string) => {
      if (drag.current?.moved) return;
      player.selectNode(player.selectedNode === id ? null : id);
    },
    [],
  );

  const onFocusGroup = useCallback(
    (id: string) => {
      if (drag.current?.moved) return;
      const box = layout.groups.find((entry) => entry.group.id === id);
      if (!box) return;
      player.setFollow(false);
      camera.fit(box, 90, 1.3);
    },
    [layout, camera],
  );

  return (
    <div
      ref={hostRef}
      className="scene"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={() => {
        player.setFollow(false);
        camera.fit(layout.bounds, 56, layout.kind === 'focus' ? 1.1 : 1);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget || (event.target as Element).tagName === 'svg') {
          if (!drag.current?.moved) player.selectNode(null);
        }
      }}
    >
      <svg className="scene-svg">
        <g ref={worldRef}>
          <SvgMap layout={layout} state={state} theme={theme} onSelectNode={onSelectNode} onFocusGroup={onFocusGroup} />
        </g>
      </svg>
      <div ref={glRef} className="scene-gl" />
    </div>
  );
}

function rectOf(layout: Layout, ids: Iterable<string>): Rect {
  const rects: Rect[] = [];
  for (const id of ids) {
    const rect = layout.nodes.get(id);
    if (rect) rects.push(rect);
  }
  return rects.length > 0 ? unionRect(rects) : layout.bounds;
}

/**
 * The camera as a storyteller: the whole picture while a chapter is introduced
 * or the flow is over, then close enough to read the pieces that are talking.
 */
function followStory(camera: Camera, layout: Layout, active: ReturnType<typeof player.active>): void {
  const schedule = player.schedule;
  const overview =
    !schedule || player.heldAtChapter !== null || (player.time === 0 && !player.playing) || player.time >= schedule.duration;
  if (overview) {
    camera.ease(camera.framing(layout.bounds, 48, layout.kind === 'focus' ? 1.1 : 1), 0.06);
    return;
  }
  followPackets(camera, layout, active);
}

/** Keep the packets in view: frame where they are and where they are going. */
function followPackets(camera: Camera, layout: Layout, active: ReturnType<typeof player.active>): void {
  const rects: Rect[] = [];
  for (const { entry, time } of active) {
    if (time > entry.end) continue;
    const to = layout.nodes.get(entry.step.to);
    const from = layout.nodes.get(entry.step.from);
    if (to) rects.push(to);
    if (from && time < entry.arrive) {
      rects.push(from);
      const point = pointAt(entry.curve, travelProgress(entry, time));
      rects.push({ x: point.x - 40, y: point.y - 40, w: 80, h: 80 });
    }
  }
  if (rects.length === 0) return;
  // In the focus view the cards are big, so stay a little further back.
  // Margins shrink on small stages so the two pieces in the shot stay readable.
  const pad = Math.min(layout.kind === 'focus' ? 190 : 150, camera.width * 0.16);
  const goal = camera.framing(unionRect(rects), pad, layout.kind === 'focus' ? 0.85 : 0.95);
  camera.ease(goal, 0.035);
}
