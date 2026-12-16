import { execFile } from 'node:child_process';
import { readdir, readFile, rm, stat } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { promisify } from 'node:util';
import { ROOT_BOARD } from '../shared/protocol.ts';
import { config } from './config.ts';

const run = promisify(execFile);

export type CompileResult =
  | { ok: true; boards: Map<string, string> }
  | { ok: false; error: string };

/**
 * Renders every board of one diagram with the D2 CLI.
 * D2 writes a single SVG when the diagram has no layers, and a folder of
 * SVGs (index.svg + one per layer) when it does. Both come back as a map of
 * board file → SVG markup, keyed with forward slashes.
 */
export async function compileDiagram(sourcePath: string, id: string): Promise<CompileResult> {
  const target = join(config.outputRoot, ...id.split('/'));
  const svgFile = `${target}.svg`;
  await Promise.all([rm(svgFile, { force: true }), rm(target, { recursive: true, force: true })]);

  try {
    await run(config.d2Binary, ['--scale=1', sourcePath, svgFile], { windowsHide: true });
  } catch (error) {
    return { ok: false, error: describeFailure(error) };
  }

  if (await isFile(svgFile)) {
    return { ok: true, boards: new Map([[ROOT_BOARD, await readFile(svgFile, 'utf8')]]) };
  }
  // An empty source compiles "successfully" but D2 writes nothing at all.
  if (!(await isDirectory(target))) return { ok: false, error: 'O diagrama está vazio: o D2 não gerou nenhuma imagem.' };
  return { ok: true, boards: await readBoardFolder(target) };
}

async function readBoardFolder(folder: string): Promise<Map<string, string>> {
  const boards = new Map<string, string>();
  const entries = await readdir(folder, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.svg')) continue;
    const absolute = join(entry.parentPath, entry.name);
    const file = relative(folder, absolute).split(sep).join('/');
    boards.set(file, await readFile(absolute, 'utf8'));
  }
  return boards;
}

async function isFile(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isFile() ?? false;
}

async function isDirectory(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isDirectory() ?? false;
}

/** D2 prints the useful part ("file:line:col: message") on stderr. */
function describeFailure(error: unknown): string {
  if (error && typeof error === 'object' && 'stderr' in error && typeof error.stderr === 'string') {
    const lines = error.stderr
      .split(/\r?\n/)
      // "err: failed to compile ..\x.d2: C:\…\docs\research\x.d2:59:46: msg" → "research/x.d2:59:46: msg"
      .map((line) =>
        line
          .replace(/^\s*err:\s*/, '')
          .replace(/^failed to compile \S+: /, '')
          .replaceAll(config.docsRoot + sep, '')
          .replaceAll(sep, '/')
          .trim(),
      )
      .filter(Boolean);
    if (lines.length > 0) return lines.join('\n');
  }
  if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
    return `D2 não foi encontrado (${config.d2Binary}). Instale o D2 ou defina D2_BIN.`;
  }
  return error instanceof Error ? error.message : String(error);
}
