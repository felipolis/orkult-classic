// The still part of the picture: lanes, groups, pieces and the lines between
// them. It re-renders only when the flow, the step, the selection or the theme
// changes; the moving packets live in the WebGL layer above.
import {
  Box,
  Building2,
  Database,
  DoorOpen,
  HardDrive,
  type LucideIcon,
  Mail,
  Monitor,
  Rows3,
  Search,
  Zap,
} from 'lucide-react';
import { memo } from 'react';
import type { NodeKind, StepKind } from '../../../model/schema.ts';
import type { Layout } from '../layout/layout.ts';
import { linkKey, nodeOf, roleOf } from '../model.ts';
import { linkCurve } from '../playback/schedule.ts';
import { accentOf, LANES, paletteOf, type ThemeName } from '../theme.ts';
import { curvePath } from './geometry.ts';

export const KIND_ICONS: Record<NodeKind, LucideIcon> = {
  client: Monitor,
  edge: DoorOpen,
  service: Box,
  queue: Rows3,
  store: Database,
  cache: Zap,
  search: Search,
  files: HardDrive,
  infra: Mail,
  external: Building2,
};

export interface MapState {
  /** Pieces the current flow touches; empty = all lit (live mode). */
  lit: ReadonlySet<string>;
  /** Pieces of the flow the story has not reached yet. */
  later: ReadonlySet<string>;
  /** Pieces at work right now (flow mode). */
  busy: ReadonlySet<string>;
  /** Lines to draw, with the kind of the latest packet that used them (null = not yet). */
  links: ReadonlyMap<string, { a: string; b: string; kind: StepKind | null }>;
  selected: string | null;
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** Break at spaces into at most `lines` lines of `max` chars; the last one is clipped. */
function wrap(text: string, max: number, lines: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= max || !line) line = next;
    else {
      out.push(line);
      line = word;
    }
  }
  if (line) out.push(line);
  if (out.length <= lines) return out;
  return [...out.slice(0, lines - 1), clip(out.slice(lines - 1).join(' '), max)];
}

interface Props {
  layout: Layout;
  state: MapState;
  theme: ThemeName;
  onSelectNode: (id: string) => void;
  onFocusGroup: (id: string) => void;
}

export const SvgMap = memo(function SvgMap({ layout, state, theme, onSelectNode, onFocusGroup }: Props) {
  const palette = paletteOf(theme);
  const allLit = state.lit.size === 0;
  const focus = layout.kind === 'focus';

  return (
    <>
      <g className={focus ? 'lanes lanes-focus' : 'lanes'}>
        {layout.lanes.map((lane, i) => (
          <g key={lane.column}>
            {focus && <rect x={lane.x} y={lane.y} width={lane.w} height={lane.h} rx={28} className="lane-box" />}
            <g transform={`translate(${lane.x + (focus ? 28 : 0)},${focus ? lane.y + 40 : lane.y - 58})`}>
              <circle cx={13} cy={-5} r={13} className="lane-num-bg" />
              <text x={13} y={0} className="lane-num" textAnchor="middle">
                {i + 1}
              </text>
              <text x={36} y={0} className="lane-title">
                {LANES[lane.column].title}
              </text>
              <text x={36} y={22} className="lane-hint">
                {LANES[lane.column].hint}
              </text>
            </g>
          </g>
        ))}
      </g>

      <g className="links">
        {[...state.links.entries()].map(([key, link]) => {
          const { curve } = linkCurve(layout, link.a, link.b);
          const color = link.kind ? palette.step[link.kind] : undefined;
          return (
            <path
              key={key}
              d={curvePath(curve)}
              className={link.kind ? 'link link-used' : 'link'}
              style={color ? { stroke: color } : undefined}
            />
          );
        })}
      </g>

      <g className="groups">
        {layout.groups.map((box) => (
          <g key={box.group.id} className="group" onClick={() => onFocusGroup(box.group.id)}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={22} className="group-box" />
            <text x={box.x + 24} y={box.y + 29} className="group-title">
              {box.group.label}
            </text>
          </g>
        ))}
      </g>

      <g className="nodes">
        {[...layout.nodes.entries()].map(([id, rect]) => {
          const node = nodeOf(id);
          const accent = accentOf(node, theme);
          const Icon = KIND_ICONS[node.kind];
          const dim = !allLit && !state.lit.has(id);
          const classes = ['node', focus ? 'node-big' : '', dim ? 'node-dim' : '', state.later.has(id) ? 'node-later' : '', state.selected === id ? 'node-selected' : '', state.busy.has(id) ? 'node-busy' : '']
            .filter(Boolean)
            .join(' ');
          const icon = focus ? 40 : 32;
          return (
            <g
              key={id}
              transform={`translate(${rect.x},${rect.y})`}
              className={classes}
              style={{ '--accent': accent } as React.CSSProperties}
              onClick={(event) => {
                event.stopPropagation();
                onSelectNode(id);
              }}
            >
              <rect width={rect.w} height={rect.h} rx={16} className="node-box" />
              <rect x={14} y={14} width={icon} height={icon} rx={10} className="node-icon-bg" />
              <Icon x={14 + icon * 0.22} y={14 + icon * 0.22} width={icon * 0.56} height={icon * 0.56} color={accent} strokeWidth={2} />
              <text x={24 + icon} y={focus ? 31 : 27} className="node-label">
                {clip(node.label, focus ? 22 : 18)}
              </text>
              <text x={24 + icon} y={focus ? 50 : 44} className="node-tech">
                {clip(node.tech, focus ? 28 : 24)}
              </text>
              {(focus ? wrap(roleOf(id), 36, 2) : [clip(roleOf(id), 29)]).map((line, i, all) => (
                <text key={i} x={14} y={rect.h - 14 - (all.length - 1 - i) * 16} className="node-role">
                  {line}
                </text>
              ))}
            </g>
          );
        })}
      </g>
    </>
  );
});

/** Lines for one flow (lit as packets pass) or for the whole system. */
export function linksFor(
  steps: readonly { from: string; to: string; kind: StepKind; passed: boolean }[],
): Map<string, { a: string; b: string; kind: StepKind | null }> {
  const map = new Map<string, { a: string; b: string; kind: StepKind | null }>();
  for (const step of steps) {
    const key = linkKey(step.from, step.to);
    const current = map.get(key);
    const kind = step.passed ? step.kind : (current?.kind ?? null);
    map.set(key, { a: step.from, b: step.to, kind });
  }
  return map;
}
