// Two ways to place the pieces, both in six lanes, left to right:
// apps → door → microservices → data → AI and support → outside.
//   system · every group and node on one big canvas;
//   focus  · only the pieces one flow touches, big, in the order they appear.
import type { Column, Flow, NodeGroup } from '../../../model/schema.ts';
import { groupById, groups, nodes } from '../model.ts';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GroupBox extends Rect {
  group: NodeGroup;
}

export interface Lane extends Rect {
  column: Column;
}

export interface Layout {
  kind: 'system' | 'focus';
  nodes: ReadonlyMap<string, Rect>;
  /** Only in the system view. */
  groups: readonly GroupBox[];
  lanes: readonly Lane[];
  bounds: Rect;
}

const NODE_W = 216;
const NODE_H = 84;
const NODE_GAP_X = 18;
const NODE_GAP_Y = 18;
const GROUP_PAD = 24;
const GROUP_HEAD = 46;
const GROUP_GAP = 36;
const COLUMN_GAP = 220;

/** How many nodes per row inside a group of each column. */
const COLUMN_GRID: Record<Column, number> = {
  clients: 1,
  edge: 1,
  services: 4,
  data: 2,
  outside: 1,
};

/** Groups side by side in a column (the microservices sit two by two). */
const COLUMN_PER_ROW: Record<Column, number> = {
  clients: 1,
  edge: 1,
  services: 2,
  data: 1,
  outside: 1,
};

const COLUMN_ORDER: readonly Column[] = ['clients', 'edge', 'services', 'data', 'outside'];

function groupSize(count: number, perRow: number): { w: number; h: number } {
  const cols = Math.min(perRow, Math.max(count, 1));
  const rows = Math.ceil(count / perRow);
  return {
    w: GROUP_PAD * 2 + cols * NODE_W + (cols - 1) * NODE_GAP_X,
    h: GROUP_HEAD + GROUP_PAD + rows * NODE_H + (rows - 1) * NODE_GAP_Y,
  };
}

function computeSystemLayout(): Layout {
  const members = new Map<string, string[]>();
  for (const node of nodes) {
    const list = members.get(node.group) ?? [];
    list.push(node.id);
    members.set(node.group, list);
  }

  const nodeRects = new Map<string, Rect>();
  const boxes: GroupBox[] = [];

  // First pass: lay out each column at x = 0, measure it.
  const columns = COLUMN_ORDER.map((column) => {
    const inColumn = groups.filter((group) => group.column === column);
    const grid = COLUMN_GRID[column];
    const perRow = COLUMN_PER_ROW[column];
    const sized = inColumn.map((group) => ({ group, ...groupSize(members.get(group.id)?.length ?? 0, grid) }));
    // Every group in a column shares the widest width, so edges line up.
    const cellW = Math.max(...sized.map((entry) => entry.w));
    const placed: GroupBox[] = [];
    let y = 0;
    for (let row = 0; row < sized.length; row += perRow) {
      const slice = sized.slice(row, row + perRow);
      const rowH = Math.max(...slice.map((entry) => entry.h));
      slice.forEach((entry, i) => {
        placed.push({ group: entry.group, x: i * (cellW + GROUP_GAP), y, w: cellW, h: rowH });
      });
      y += rowH + GROUP_GAP;
    }
    const width = Math.min(perRow, sized.length) * cellW + (Math.min(perRow, sized.length) - 1) * GROUP_GAP;
    return { column, placed, width, height: y - GROUP_GAP, grid };
  });

  // Second pass: shift columns right and centre them vertically on the tallest.
  const tallest = Math.max(...columns.map((column) => column.height));
  let x = 0;
  for (const column of columns) {
    const dy = (tallest - column.height) / 2;
    for (const box of column.placed) {
      const placedBox: GroupBox = { ...box, x: box.x + x, y: box.y + dy };
      boxes.push(placedBox);
      const ids = members.get(box.group.id) ?? [];
      const cols = Math.min(column.grid, ids.length);
      const contentW = cols * NODE_W + (cols - 1) * NODE_GAP_X;
      const offsetX = placedBox.x + (placedBox.w - contentW) / 2;
      ids.forEach((id, i) => {
        const col = i % column.grid;
        const row = Math.floor(i / column.grid);
        nodeRects.set(id, {
          x: offsetX + col * (NODE_W + NODE_GAP_X),
          y: placedBox.y + GROUP_HEAD + row * (NODE_H + NODE_GAP_Y),
          w: NODE_W,
          h: NODE_H,
        });
      });
    }
    x += column.width + COLUMN_GAP;
  }

  const lanes: Lane[] = COLUMN_ORDER.flatMap((column) => {
    const inColumn = boxes.filter((box) => box.group.column === column);
    return inColumn.length > 0 ? [{ column, ...unionRect(inColumn) }] : [];
  });

  return {
    kind: 'system',
    nodes: nodeRects,
    groups: boxes,
    lanes,
    bounds: { x: 0, y: 0, w: x - COLUMN_GAP, h: tallest },
  };
}

// ── focus view ──

const FOCUS_W = 256;
const FOCUS_H = 112;
const FOCUS_GAP_X = 24;
const FOCUS_GAP_Y = 28;
const LANE_PAD = 28;
const LANE_HEAD = 84;
const LANE_GAP = 110;
/** More pieces than this in a lane open a second column inside it. */
const PER_SUB_COLUMN = 7;

function computeFocusLayout(flow: Flow): Layout {
  // Pieces in the order the story meets them.
  const order: string[] = [];
  for (const step of flow.steps) {
    for (const id of [step.from, step.to]) if (!order.includes(id)) order.push(id);
  }
  const columnOf = (id: string): Column => {
    const node = nodes.find((entry) => entry.id === id);
    const group = node ? groupById.get(node.group) : undefined;
    if (!group) throw new Error(`no group for "${id}"`);
    return group.column;
  };

  const sized = COLUMN_ORDER.map((column) => {
    const ids = order.filter((id) => columnOf(id) === column);
    const subColumns = Math.max(1, Math.ceil(ids.length / PER_SUB_COLUMN));
    const rows = Math.ceil(ids.length / subColumns);
    return {
      column,
      ids,
      subColumns,
      rows,
      w: LANE_PAD * 2 + subColumns * FOCUS_W + (subColumns - 1) * FOCUS_GAP_X,
      contentH: rows * FOCUS_H + Math.max(0, rows - 1) * FOCUS_GAP_Y,
    };
  }).filter((lane) => lane.ids.length > 0);

  const laneH = LANE_HEAD + LANE_PAD + Math.max(...sized.map((lane) => lane.contentH));
  const nodeRects = new Map<string, Rect>();
  const lanes: Lane[] = [];
  let x = 0;
  for (const lane of sized) {
    lanes.push({ column: lane.column, x, y: 0, w: lane.w, h: laneH });
    const top = LANE_HEAD + (laneH - LANE_HEAD - LANE_PAD - lane.contentH) / 2;
    lane.ids.forEach((id, i) => {
      // Fill a sub-column top to bottom before opening the next one.
      const col = Math.floor(i / lane.rows);
      const row = i % lane.rows;
      nodeRects.set(id, {
        x: x + LANE_PAD + col * (FOCUS_W + FOCUS_GAP_X),
        y: top + row * (FOCUS_H + FOCUS_GAP_Y),
        w: FOCUS_W,
        h: FOCUS_H,
      });
    });
    x += lane.w + LANE_GAP;
  }

  return {
    kind: 'focus',
    nodes: nodeRects,
    groups: [],
    lanes,
    bounds: { x: 0, y: 0, w: x - LANE_GAP, h: laneH },
  };
}

let systemCache: Layout | null = null;
const focusCache = new Map<string, Layout>();

export function systemLayout(): Layout {
  systemCache ??= computeSystemLayout();
  return systemCache;
}

export function focusLayout(flow: Flow): Layout {
  let layout = focusCache.get(flow.id);
  if (!layout) {
    layout = computeFocusLayout(flow);
    focusCache.set(flow.id, layout);
  }
  return layout;
}

export function unionRect(rects: readonly Rect[]): Rect {
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.w));
  const y1 = Math.max(...rects.map((r) => r.y + r.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
