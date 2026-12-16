/** Contract between the viewer server and the web app. */

export type DiagramStatus = 'compiling' | 'ok' | 'error';

/** One rendered board of a diagram: the root view or a clickable layer. */
export interface BoardSummary {
  /** Path of the rendered SVG relative to the diagram, e.g. "index.svg" or "feed.svg". */
  file: string;
  /** Human label shown in the sidebar and breadcrumb. */
  name: string;
}

export interface DiagramSummary {
  /** Path of the .d2 file relative to the docs root, without extension, e.g. "research/x". */
  id: string;
  title: string;
  /** Folder the diagram lives in, e.g. "research". Empty for the docs root. */
  group: string;
  status: DiagramStatus;
  /** Compiler output when status is "error". The last good render keeps being served. */
  error: string | null;
  boards: BoardSummary[];
  /** Increments on every successful render, so clients know when to refetch. */
  revision: number;
}

/** Sent over /api/events whenever any diagram changes. */
export interface DiagramsEvent {
  diagrams: DiagramSummary[];
}

export const ROOT_BOARD = 'index.svg';
