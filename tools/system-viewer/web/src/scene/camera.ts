// Pan and zoom shared by the SVG layer and the WebGL layer: one transform,
// written straight to the DOM and to the Pixi stage, never through React.
import type { Rect } from '../layout/layout.ts';

export const MIN_ZOOM = 0.12;
export const MAX_ZOOM = 2.4;

export class Camera {
  x = 0;
  y = 0;
  k = 0.3;
  width = 1;
  height = 1;
  /** Screen pixels covered at the bottom (the narration); framing centres above it. */
  insetBottom = 0;
  private target: { x: number; y: number; k: number } | null = null;
  private listeners = new Set<() => void>();

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.emit();
  }

  setInsetBottom(px: number): void {
    this.insetBottom = Math.max(0, Math.min(px, this.height * 0.6));
  }

  /** Where a world rect would sit to fill the free view, with padding in screen pixels. */
  framing(rect: Rect, pad = 80, maxZoom = 1.15): { x: number; y: number; k: number } {
    const free = Math.max(1, this.height - this.insetBottom);
    const k = Math.min(
      maxZoom,
      Math.max(MIN_ZOOM, Math.min((this.width - pad * 2) / rect.w, (free - pad * 2) / rect.h)),
    );
    return {
      k,
      x: this.width / 2 - (rect.x + rect.w / 2) * k,
      y: free / 2 - (rect.y + rect.h / 2) * k,
    };
  }

  /** Glide to a rect; `instant` skips the glide. */
  fit(rect: Rect, pad?: number, maxZoom?: number, instant = false): void {
    const goal = this.framing(rect, pad, maxZoom);
    if (instant) {
      Object.assign(this, goal);
      this.target = null;
      this.emit();
    } else {
      this.target = goal;
    }
  }

  /** Follow mode: move a little toward a goal every frame. */
  ease(goal: { x: number; y: number; k: number }, rate: number): void {
    this.target = null;
    this.x += (goal.x - this.x) * rate;
    this.y += (goal.y - this.y) * rate;
    this.k += (goal.k - this.k) * rate;
    this.emit();
  }

  /** Advance a pending glide; call once per frame. */
  step(): void {
    if (!this.target) return;
    const t = this.target;
    this.x += (t.x - this.x) * 0.14;
    this.y += (t.y - this.y) * 0.14;
    this.k += (t.k - this.k) * 0.14;
    if (Math.abs(t.k - this.k) < 0.0005 && Math.abs(t.x - this.x) < 0.5 && Math.abs(t.y - this.y) < 0.5) {
      Object.assign(this, t);
      this.target = null;
    }
    this.emit();
  }

  pan(dx: number, dy: number): void {
    this.target = null;
    this.x += dx;
    this.y += dy;
    this.emit();
  }

  zoomAt(screenX: number, screenY: number, factor: number): void {
    this.target = null;
    const k = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, this.k * factor));
    const wx = (screenX - this.x) / this.k;
    const wy = (screenY - this.y) / this.k;
    this.k = k;
    this.x = screenX - wx * k;
    this.y = screenY - wy * k;
    this.emit();
  }
}
