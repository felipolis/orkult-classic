import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const here = import.meta.dirname;

export const config = {
  host: '127.0.0.1',
  port: Number(process.env.PORT ?? 4800),
  /** Folder scanned for *.d2 diagrams. Files starting with "_" are partials. */
  docsRoot: resolve(here, '../../../docs'),
  /** Built web app served by this server (`vite build` output). */
  webRoot: resolve(here, '../web/dist'),
  /** Scratch folder for compiler output, unique per process so two servers never share it. Renders are kept in memory. */
  outputRoot: mkdtempSync(join(tmpdir(), 'orkult-diagram-viewer-')),
  d2Binary: findD2Binary(),
} as const;

/** D2_BIN wins; otherwise the default Windows install folder; otherwise PATH. */
function findD2Binary(): string {
  if (process.env.D2_BIN) return process.env.D2_BIN;
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    const installed = join(localAppData, 'Programs', 'D2', 'd2.exe');
    if (existsSync(installed)) return installed;
  }
  return 'd2';
}
