import { readdir } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import { ROOT_BOARD, type BoardSummary, type DiagramSummary } from '../shared/protocol.ts';
import { compileDiagram } from './compiler.ts';
import { config } from './config.ts';

interface DiagramEntry {
  summary: DiagramSummary;
  sourcePath: string;
  /** Last successful render, kept while the source has errors. */
  boards: Map<string, string>;
  /** Set when a change arrives mid-compile, so it compiles once more after. */
  pending: boolean;
  compiling: Promise<void> | null;
}

type Listener = (diagrams: DiagramSummary[]) => void;

/** Owns the list of diagrams under the docs root and their latest renders. */
export class DiagramRegistry {
  private readonly entries = new Map<string, DiagramEntry>();
  private readonly listeners = new Set<Listener>();

  list(): DiagramSummary[] {
    return [...this.entries.values()]
      .map((entry) => entry.summary)
      .sort((a, b) => a.group.localeCompare(b.group) || a.title.localeCompare(b.title));
  }

  board(id: string, file: string): string | undefined {
    return this.entries.get(id)?.boards.get(file);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Re-reads the folder (files may have been added or removed) and recompiles. */
  async refresh(changedFile?: string): Promise<void> {
    const found = await findDiagramFiles(config.docsRoot);
    const ids = new Set(found.map(toId));

    for (const id of this.entries.keys()) {
      if (!ids.has(id)) this.entries.delete(id);
    }
    for (const sourcePath of found) {
      const id = toId(sourcePath);
      if (!this.entries.has(id)) this.entries.set(id, createEntry(id, sourcePath));
    }
    this.emit();

    // A partial (or an unknown change) can affect every diagram that imports it.
    const changedId = changedFile ? toId(join(config.docsRoot, changedFile)) : null;
    const targets = changedId && this.entries.has(changedId) ? [changedId] : [...this.entries.keys()];
    await Promise.all(targets.map((id) => this.compile(id)));
  }

  private compile(id: string): Promise<void> {
    const entry = this.entries.get(id);
    if (!entry) return Promise.resolve();
    if (entry.compiling) {
      entry.pending = true;
      return entry.compiling;
    }

    entry.compiling = (async () => {
      do {
        entry.pending = false;
        entry.summary = { ...entry.summary, status: 'compiling' };
        this.emit();

        const result = await compileDiagram(entry.sourcePath, id).catch(
          (error: unknown) => ({ ok: false, error: error instanceof Error ? error.message : String(error) }) as const,
        );
        if (result.ok) {
          entry.boards = result.boards;
          entry.summary = {
            ...entry.summary,
            status: 'ok',
            error: null,
            boards: describeBoards(result.boards),
            revision: entry.summary.revision + 1,
          };
        } else {
          entry.summary = { ...entry.summary, status: 'error', error: result.error };
        }
        this.emit();
      } while (entry.pending);
      entry.compiling = null;
    })();
    return entry.compiling;
  }

  private emit(): void {
    const diagrams = this.list();
    for (const listener of this.listeners) listener(diagrams);
  }
}

function createEntry(id: string, sourcePath: string): DiagramEntry {
  const slash = id.lastIndexOf('/');
  return {
    sourcePath,
    boards: new Map(),
    pending: false,
    compiling: null,
    summary: {
      id,
      title: prettify(basename(id)),
      group: slash === -1 ? '' : id.slice(0, slash),
      status: 'compiling',
      error: null,
      boards: [],
      revision: 0,
    },
  };
}

async function findDiagramFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.d2') && !entry.name.startsWith('_'))
    .map((entry) => join(entry.parentPath, entry.name));
}

function toId(sourcePath: string): string {
  return relative(config.docsRoot, sourcePath).split(sep).join('/').replace(/\.d2$/, '');
}

/** "bluesky" → "Bluesky", "orkult-overview" → "Orkult Overview", "x" → "X". */
function prettify(name: string): string {
  return name
    .split(/[-_]/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

/** Root first, then layers in path order. "feed/index.svg" and "feed.svg" are both "feed". */
function describeBoards(boards: Map<string, string>): BoardSummary[] {
  return [...boards.keys()]
    .sort((a, b) => (a === ROOT_BOARD ? -1 : b === ROOT_BOARD ? 1 : a.localeCompare(b)))
    .map((file) => ({ file, name: boardName(file) }));
}

function boardName(file: string): string {
  if (file === ROOT_BOARD) return 'Visão geral';
  const parts = file.replace(/\.svg$/, '').split('/');
  if (parts.at(-1) === 'index') parts.pop();
  return parts.join(' › ');
}
