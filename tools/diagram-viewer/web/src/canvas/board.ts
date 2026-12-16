import type { Rect, Size } from './viewport.ts';

/** Natural size of a rendered D2 board (D2 is run with --scale=1). */
export function boardSize(root: SVGSVGElement): Size {
  return { width: root.width.baseVal.value, height: root.height.baseVal.value };
}

export interface BoardNode {
  label: string;
  element: SVGGElement;
}

/**
 * Every shape D2 drew, with its label. D2 wraps each shape as
 * `<g class="<id>"><g class="shape">…</g><text>…</text></g>`.
 */
export function collectNodes(root: SVGSVGElement): BoardNode[] {
  const nodes: BoardNode[] = [];
  for (const shape of root.querySelectorAll('g.shape')) {
    const group = shape.parentElement;
    if (!(group instanceof SVGGElement)) continue;
    const label = [...group.querySelectorAll(':scope > text')]
      .map((text) => [...text.querySelectorAll('tspan')].map((span) => span.textContent).join(' ') || text.textContent)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (label) nodes.push({ label, element: group });
  }
  return nodes;
}

/** Bounding box of an element in content coords (unaffected by the current zoom). */
export function contentRect(element: Element, host: HTMLElement, zoom: number): Rect {
  const box = element.getBoundingClientRect();
  const origin = host.getBoundingClientRect();
  return {
    x: (box.left - origin.left) / zoom,
    y: (box.top - origin.top) / zoom,
    width: box.width / zoom,
    height: box.height / zoom,
  };
}

/** D2 board links are relative file paths ("feed.svg", "index.svg", "../index.svg"). */
export function resolveBoardLink(currentBoard: string, href: string): string {
  return new URL(href, `https://board.local/${currentBoard}`).pathname.slice(1);
}

const DIAGRAM_LINK = 'diagram:';

/**
 * A link to another diagram of the docs folder, written in D2 as
 * `link: "diagram:architecture/orkult-decisions"`, optionally with a board
 * after "#" ("diagram:architecture/orkult#local.svg"). Splitting a big
 * diagram across files gives each file its own D2 compile budget.
 */
export function parseDiagramLink(href: string): { diagramId: string; board: string | null } | null {
  if (!href.startsWith(DIAGRAM_LINK)) return null;
  const [diagramId, board] = href.slice(DIAGRAM_LINK.length).split('#', 2);
  return diagramId ? { diagramId, board: board || null } : null;
}
