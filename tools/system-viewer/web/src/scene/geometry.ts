// Curves between two pieces. One curve per pair: an answer travels the same
// line as its request, just backwards, so the picture never doubles up.
import type { Rect } from '../layout/layout.ts';

export interface Point {
  x: number;
  y: number;
}

export interface Curve {
  p0: Point;
  p1: Point;
  p2: Point;
  p3: Point;
  length: number;
}

function cubic(c: Curve, t: number): Point {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const d = 3 * u * t * t;
  const e = t * t * t;
  return {
    x: a * c.p0.x + b * c.p1.x + d * c.p2.x + e * c.p3.x,
    y: a * c.p0.y + b * c.p1.y + d * c.p2.y + e * c.p3.y,
  };
}

export function pointAt(curve: Curve, t: number): Point {
  return cubic(curve, Math.min(1, Math.max(0, t)));
}

/** Curve from `a` to `b`; the caller decides the direction of travel. */
export function curveBetween(a: Rect, b: Rect): Curve {
  const acx = a.x + a.w / 2;
  const bcx = b.x + b.w / 2;
  const acy = a.y + a.h / 2;
  const bcy = b.y + b.h / 2;
  let p0: Point;
  let p3: Point;
  let p1: Point;
  let p2: Point;

  const sameColumn = Math.abs(acx - bcx) < Math.max(a.w, b.w) * 0.75;
  if (!sameColumn) {
    // Leave from the facing sides; bend horizontally.
    const forward = bcx > acx;
    p0 = { x: forward ? a.x + a.w : a.x, y: acy };
    p3 = { x: forward ? b.x : b.x + b.w, y: bcy };
    const pull = Math.max(80, Math.abs(p3.x - p0.x) * 0.45);
    p1 = { x: p0.x + (forward ? pull : -pull), y: p0.y };
    p2 = { x: p3.x - (forward ? pull : -pull), y: p3.y };
  } else if (Math.abs(acy - bcy) < Math.max(a.h, b.h)) {
    // Side by side in a row: hop over the top.
    const forward = bcx > acx;
    p0 = { x: acx, y: a.y };
    p3 = { x: bcx, y: b.y };
    const lift = 60 + Math.abs(bcx - acx) * 0.15;
    p1 = { x: p0.x + (forward ? 20 : -20), y: p0.y - lift };
    p2 = { x: p3.x - (forward ? 20 : -20), y: p3.y - lift };
  } else {
    // Same column, different rows: arc out of the right side.
    p0 = { x: a.x + a.w, y: acy };
    p3 = { x: b.x + b.w, y: bcy };
    const bulge = 70 + Math.abs(bcy - acy) * 0.18;
    p1 = { x: p0.x + bulge, y: p0.y };
    p2 = { x: p3.x + bulge, y: p3.y };
  }

  const curve: Curve = { p0, p1, p2, p3, length: 0 };
  let length = 0;
  let previous = p0;
  for (let i = 1; i <= 24; i += 1) {
    const point = cubic(curve, i / 24);
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
    previous = point;
  }
  curve.length = length;
  return curve;
}

export function curvePath(c: Curve): string {
  return `M${c.p0.x},${c.p0.y} C${c.p1.x},${c.p1.y} ${c.p2.x},${c.p2.y} ${c.p3.x},${c.p3.y}`;
}
