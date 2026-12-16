/** Pan/zoom math, kept free of React so it is easy to reason about. */

/** Screen position = content position × k + (x, y). */
export interface View {
  x: number;
  y: number;
  k: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Size {
  x: number;
  y: number;
}

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 6;
const FIT_MARGIN = 0.92;

const clampZoom = (k: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, k));

/** Zooms by `factor` keeping the content under `point` (screen coords) still. */
export function zoomAt(view: View, point: { x: number; y: number }, factor: number): View {
  const k = clampZoom(view.k * factor);
  const ratio = k / view.k;
  return { k, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio };
}

/** Whole content visible and centred, never enlarged past 100%. */
export function fitView(content: Size, screen: Size): View {
  const k = clampZoom(Math.min(1, (screen.width / content.width) * FIT_MARGIN, (screen.height / content.height) * FIT_MARGIN));
  return centreOn({ x: 0, y: 0, ...content }, screen, k);
}

/** Puts the centre of `rect` (content coords) at the centre of the screen. */
export function centreOn(rect: Rect, screen: Size, k: number): View {
  return {
    k,
    x: screen.width / 2 - (rect.x + rect.width / 2) * k,
    y: screen.height / 2 - (rect.y + rect.height / 2) * k,
  };
}

/** The part of the content currently on screen, in content coords. */
export function visibleRect(view: View, screen: Size): Rect {
  return { x: -view.x / view.k, y: -view.y / view.k, width: screen.width / view.k, height: screen.height / view.k };
}

/**
 * Wheel deltas differ a lot between mice and trackpads (and pinch arrives as
 * ctrl+wheel with small deltas). An exponential keeps every device smooth.
 */
export function wheelZoomFactor(event: WheelEvent): number {
  const lineScale = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
  const intensity = event.ctrlKey ? 0.01 : 0.0018;
  return Math.exp(-event.deltaY * lineScale * intensity);
}
