// Turns a flow into a timeline: when each packet leaves, arrives and lets the
// next one go. Pure function of the flow and the layout, so scrubbing is exact.
import type { Flow, Step } from '../../../model/schema.ts';
import type { Layout } from '../layout/layout.ts';
import { linkKey } from '../model.ts';
import { type Curve, curveBetween } from '../scene/geometry.ts';

export interface TimedStep {
  readonly index: number;
  readonly step: Step;
  /** Leaves the source. */
  readonly start: number;
  /** Reaches the target. */
  readonly arrive: number;
  /** Target finished working; dependants may leave. */
  readonly end: number;
  readonly curve: Curve;
  /** True when the packet runs the shared curve backwards. */
  readonly reverse: boolean;
  /** Index into Schedule.chapters. */
  readonly chapter: number;
}

export interface Chapter {
  readonly title: string;
  /** First step of the chapter. */
  readonly first: number;
  /** When its first packet leaves. */
  readonly start: number;
}

export interface Schedule {
  readonly flow: Flow;
  readonly steps: readonly TimedStep[];
  readonly chapters: readonly Chapter[];
  readonly duration: number;
}

const DEFAULT_WORK = 260;
const MIN_TRAVEL = 720;
const MAX_TRAVEL = 1900;
const MS_PER_PX = 0.8;

/** Curves per layout: the same pair sits elsewhere in each view. */
const curveCache = new WeakMap<Layout, Map<string, Curve>>();

/** The single curve shared by a pair, drawn from the alphabetically first node. */
export function linkCurve(layout: Layout, a: string, b: string): { curve: Curve; reverse: boolean } {
  const key = linkKey(a, b);
  const [first, second] = a < b ? [a, b] : [b, a];
  let curves = curveCache.get(layout);
  if (!curves) {
    curves = new Map();
    curveCache.set(layout, curves);
  }
  let curve = curves.get(key);
  if (!curve) {
    const ra = layout.nodes.get(first);
    const rb = layout.nodes.get(second);
    if (!ra || !rb) throw new Error(`no layout for ${key}`);
    curve = curveBetween(ra, rb);
    curves.set(key, curve);
  }
  return { curve, reverse: a !== first };
}

export function buildSchedule(flow: Flow, layout: Layout): Schedule {
  const ends = new Map<string, number>();
  const timed: TimedStep[] = [];
  const chapters: { title: string; first: number }[] = [];
  flow.steps.forEach((step, index) => {
    if (step.chapter || index === 0) chapters.push({ title: step.chapter ?? flow.title, first: index });
    let start = 0;
    if (step.after) {
      for (const id of step.after) start = Math.max(start, ends.get(id) ?? 0);
    } else if (index > 0) {
      start = timed[index - 1]!.end;
    }
    const { curve, reverse } = linkCurve(layout, step.from, step.to);
    const travel = Math.min(MAX_TRAVEL, Math.max(MIN_TRAVEL, curve.length * MS_PER_PX));
    const arrive = start + travel;
    const end = arrive + (step.work ?? DEFAULT_WORK);
    timed.push({ index, step, start, arrive, end, curve, reverse, chapter: chapters.length - 1 });
    if (step.id) ends.set(step.id, end);
  });
  const duration = Math.max(0, ...timed.map((entry) => entry.end)) + 400;
  // Steps may run in parallel, so a chapter starts when its earliest packet leaves.
  const timedChapters = chapters.map((chapter, i) => ({
    ...chapter,
    start: Math.min(...timed.filter((entry) => entry.chapter === i).map((entry) => entry.start)),
  }));
  return { flow, steps: timed, chapters: timedChapters, duration };
}

/** Easing for packet travel: quick start, gentle arrival. */
export function travelProgress(entry: TimedStep, time: number): number {
  const raw = (time - entry.start) / (entry.arrive - entry.start);
  const t = Math.min(1, Math.max(0, raw));
  const eased = 1 - (1 - t) ** 2.2;
  return entry.reverse ? 1 - eased : eased;
}
