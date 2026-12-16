// The clock. Three modes:
//   flow  · one flow, with play, pause, step and scrub; shown either alone
//           (only its pieces, big) or on the whole system;
//   live  · the whole system busy at once, random flows overlapping;
//   map   · nothing chosen: the whole system, still, to look around.
// The WebGL layer reads it every frame; React only hears about real changes.
import { useSyncExternalStore } from 'react';
import { focusLayout, type Layout, systemLayout } from '../layout/layout.ts';
import { flowById, flows } from '../model.ts';
import { buildSchedule, type Schedule, type TimedStep } from './schedule.ts';

export type Mode = 'flow' | 'live' | 'map';
/** focus: only the flow's pieces; system: the flow drawn over everything. */
export type View = 'focus' | 'system';

export interface LiveRun {
  readonly id: number;
  readonly schedule: Schedule;
  readonly offset: number;
}

export interface Arrival {
  readonly id: number;
  readonly at: number;
  readonly flowTitle: string;
  readonly entry: TimedStep;
}

export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

const LIVE_SPAWN_EVERY = 1800;
const LIVE_MAX_RUNS = 7;
const LOG_SIZE = 240;

class Player {
  mode: Mode = 'flow';
  /** Opens on the heart of the site: a scrap landing on a friend's page. */
  flowId: string = flowById.has('send-scrap') ? 'send-scrap' : (flows[0]?.id ?? '');
  schedule: Schedule | null = null;
  time = 0;
  playing = false;
  speed = 1;
  /** Stop here (used by "next step"). */
  private pauseAt: number | null = null;
  selectedNode: string | null = null;
  selectedStep: number | null = null;
  follow = true;
  view: View = 'focus';
  /** Guided: stop at the start of every chapter so the narration can be read. */
  guided = true;
  /** The chapter the clock stopped in front of (guided mode), if any. */
  heldAtChapter: number | null = null;

  liveRuns: LiveRun[] = [];
  arrivals: Arrival[] = [];
  private nextRunId = 1;
  private nextArrivalId = 1;
  private lastSpawn = -Infinity;

  private started = false;
  private frameListeners = new Set<() => void>();
  private changeListeners = new Set<() => void>();
  private version = 0;
  private phase = '';
  private lastFrame = 0;
  private raf = 0;

  constructor() {
    // The first picture already needs a schedule, before the clock starts.
    this.selectFlow(this.flowId, false);
  }

  /** Start the clock. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.raf = requestAnimationFrame(this.tick);
  }

  /** Where the pieces sit right now. */
  get layout(): Layout {
    const flow = flowById.get(this.flowId);
    return this.mode === 'flow' && this.view === 'focus' && flow ? focusLayout(flow) : systemLayout();
  }

  // ── subscriptions ──
  onFrame(listener: () => void): () => void {
    this.frameListeners.add(listener);
    return () => this.frameListeners.delete(listener);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.changeListeners.add(listener);
    return () => this.changeListeners.delete(listener);
  };

  getVersion = (): number => this.version;

  private changed(): void {
    this.version += 1;
    for (const listener of this.changeListeners) listener();
  }

  // ── commands ──
  selectFlow(id: string, autoplay = true): void {
    const flow = flowById.get(id);
    if (!flow) return;
    this.mode = 'flow';
    this.flowId = id;
    this.schedule = buildSchedule(flow, this.layout);
    this.time = 0;
    this.pauseAt = null;
    this.playing = autoplay;
    this.selectedStep = null;
    this.selectedNode = null;
    this.heldAtChapter = null;
    this.follow = true;
    this.phase = '';
    this.changed();
  }

  /** Same flow, same moment, other picture. */
  setView(view: View): void {
    if (view === this.view) return;
    this.view = view;
    if (this.mode !== 'flow' || !this.schedule) {
      this.changed();
      return;
    }
    // Travel times depend on distances, so keep the place in the story, not the clock.
    const arrived = this.arrivedCount();
    this.schedule = buildSchedule(this.schedule.flow, this.layout);
    this.time = arrived > 0 ? this.schedule.steps[arrived - 1]!.arrive : 0;
    this.pauseAt = null;
    this.heldAtChapter = null;
    this.follow = true;
    this.changed();
  }

  setGuided(guided: boolean): void {
    this.guided = guided;
    this.changed();
  }

  /** Jump to the start of a chapter and play it. */
  playChapter(index: number): void {
    const chapter = this.schedule?.chapters[index];
    if (!chapter) return;
    this.time = chapter.start;
    this.heldAtChapter = null;
    this.selectedStep = null;
    this.pauseAt = null;
    this.playing = true;
    this.changed();
  }

  setMode(mode: Mode): void {
    if (mode === this.mode) return;
    if (mode === 'map') {
      this.mode = 'map';
      this.liveRuns = [];
      this.playing = false;
      this.pauseAt = null;
      this.selectedStep = null;
      this.heldAtChapter = null;
      this.changed();
    } else if (mode === 'live') {
      this.mode = 'live';
      this.liveRuns = [];
      this.arrivals = [];
      this.time = 0;
      this.lastSpawn = -Infinity;
      this.playing = true;
      this.pauseAt = null;
      this.selectedStep = null;
      this.changed();
    } else {
      this.selectFlow(this.flowId, false);
    }
  }

  togglePlay(): void {
    if (this.mode === 'map') return;
    if (this.mode === 'flow' && this.schedule && this.time >= this.schedule.duration) this.time = 0;
    this.playing = !this.playing;
    this.pauseAt = null;
    // Resuming from a chapter stop: let the clock pass that chapter's start.
    if (this.playing && this.heldAtChapter !== null) this.time += 1;
    this.heldAtChapter = null;
    this.changed();
  }

  setSpeed(speed: number): void {
    this.speed = speed;
    this.changed();
  }

  seek(time: number): void {
    if (!this.schedule) return;
    this.time = Math.min(Math.max(0, time), this.schedule.duration);
    this.pauseAt = null;
    this.heldAtChapter = null;
    this.changed();
  }

  /** Play until the next packet arrives, then pause. */
  nextStep(): void {
    if (this.mode !== 'flow' || !this.schedule) return;
    const upcoming = this.schedule.steps.map((entry) => entry.arrive).filter((at) => at > this.time + 1);
    if (upcoming.length === 0) return;
    this.pauseAt = Math.min(...upcoming);
    if (this.heldAtChapter !== null) this.time += 1;
    this.heldAtChapter = null;
    this.playing = true;
    this.changed();
  }

  /** Jump back to where the latest started packet left. */
  previousStep(): void {
    if (this.mode !== 'flow' || !this.schedule) return;
    const earlier = this.schedule.steps.map((entry) => entry.arrive).filter((at) => at < this.time - 1);
    const target = earlier.length > 1 ? earlier.sort((a, b) => a - b).at(-2)! : 0;
    this.time = target;
    this.playing = false;
    this.pauseAt = null;
    this.heldAtChapter = null;
    this.changed();
  }

  jumpToStep(index: number): void {
    const entry = this.schedule?.steps[index];
    if (!entry) return;
    this.time = entry.start;
    this.selectedStep = index;
    this.pauseAt = entry.arrive;
    this.heldAtChapter = null;
    this.playing = true;
    this.changed();
  }

  selectNode(id: string | null): void {
    this.selectedNode = id;
    this.changed();
  }

  selectStep(index: number | null): void {
    this.selectedStep = index;
    this.changed();
  }

  setFollow(follow: boolean): void {
    if (this.follow === follow) return;
    this.follow = follow;
    this.changed();
  }

  // ── reading ──
  /** Packets in flight and pieces at work, for every run on screen. */
  active(): { entry: TimedStep; time: number; runId: number }[] {
    const out: { entry: TimedStep; time: number; runId: number }[] = [];
    if (this.mode === 'flow' && this.schedule) {
      for (const entry of this.schedule.steps) {
        if (this.time >= entry.start && this.time < entry.end + 700) out.push({ entry, time: this.time, runId: 0 });
      }
    } else {
      for (const run of this.liveRuns) {
        const local = this.time - run.offset;
        for (const entry of run.schedule.steps) {
          if (local >= entry.start && local < entry.end + 700) out.push({ entry, time: local, runId: run.id });
        }
      }
    }
    return out;
  }

  /** In flow mode: pieces a packet is travelling to or working in right now. */
  busyNodes(): string[] {
    if (!this.schedule) return [];
    const ids = new Set<string>();
    for (const entry of this.schedule.steps) {
      if (this.time >= entry.start && this.time < entry.end) ids.add(entry.step.to);
    }
    return [...ids].sort();
  }

  /** In flow mode: the steps whose packet already left. */
  startedCount(): number {
    if (!this.schedule) return 0;
    return this.schedule.steps.filter((entry) => entry.start <= this.time).length;
  }

  /** In flow mode: the steps whose packet already arrived. */
  arrivedCount(): number {
    if (!this.schedule) return 0;
    return this.schedule.steps.filter((entry) => entry.arrive <= this.time).length;
  }

  // ── the clock ──
  private tick = (now: number): void => {
    const dt = this.lastFrame ? Math.min(64, now - this.lastFrame) : 16;
    this.lastFrame = now;
    if (this.playing) this.advance(dt * this.speed);
    for (const listener of this.frameListeners) listener();
    this.raf = requestAnimationFrame(this.tick);
  };

  private advance(ms: number): void {
    if (this.mode === 'map') return;
    const before = this.time;
    this.time += ms;
    if (this.mode === 'flow' && this.schedule) {
      if (this.guided && this.pauseAt === null) {
        // Hold in front of the next chapter so its title can be read first.
        const next = this.schedule.chapters.findIndex((chapter, i) => i > 0 && chapter.start > before && chapter.start <= this.time);
        if (next > 0) {
          this.time = this.schedule.chapters[next]!.start;
          this.heldAtChapter = next;
          this.playing = false;
          this.changed();
          return;
        }
      }
      if (this.pauseAt !== null && this.time >= this.pauseAt) {
        this.time = this.pauseAt;
        this.pauseAt = null;
        this.playing = false;
        this.changed();
      }
      if (this.time >= this.schedule.duration) {
        this.time = this.schedule.duration;
        this.playing = false;
        this.changed();
      }
      const phase = this.flowPhase();
      if (phase !== this.phase) {
        this.phase = phase;
        this.changed();
      }
      return;
    }
    this.advanceLive(before);
  }

  private flowPhase(): string {
    if (!this.schedule) return '';
    let started = 0;
    let arrived = 0;
    let ended = 0;
    for (const entry of this.schedule.steps) {
      if (entry.start <= this.time) started += 1;
      if (entry.arrive <= this.time) arrived += 1;
      if (entry.end <= this.time) ended += 1;
    }
    return `${started}:${arrived}:${ended}`;
  }

  private advanceLive(before: number): void {
    let dirty = false;
    if (this.time - this.lastSpawn >= LIVE_SPAWN_EVERY && this.liveRuns.length < LIVE_MAX_RUNS && flows.length > 0) {
      const flow = flows[Math.floor(Math.random() * flows.length)]!;
      this.liveRuns.push({ id: this.nextRunId++, schedule: buildSchedule(flow, systemLayout()), offset: this.time });
      this.lastSpawn = this.time;
      dirty = true;
    }
    for (const run of this.liveRuns) {
      for (const entry of run.schedule.steps) {
        const at = run.offset + entry.arrive;
        if (at > before && at <= this.time) {
          this.arrivals.push({ id: this.nextArrivalId++, at, flowTitle: run.schedule.flow.title, entry });
          dirty = true;
        }
      }
    }
    if (this.arrivals.length > LOG_SIZE) this.arrivals.splice(0, this.arrivals.length - LOG_SIZE);
    const alive = this.liveRuns.filter((run) => this.time < run.offset + run.schedule.duration + 800);
    if (alive.length !== this.liveRuns.length) {
      this.liveRuns = alive;
      dirty = true;
    }
    if (dirty) this.changed();
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
  }
}

export const player = new Player();

/** Re-renders the caller whenever the player reports a real change. */
export function usePlayer(): Player {
  useSyncExternalStore(player.subscribe, player.getVersion);
  return player;
}
