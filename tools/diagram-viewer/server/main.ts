import { rmSync, watch } from 'node:fs';
import { config } from './config.ts';
import { createViewerServer } from './http.ts';
import { DiagramRegistry } from './registry.ts';

// The scratch folder is ours alone; remove it however the process ends.
process.on('exit', () => rmSync(config.outputRoot, { recursive: true, force: true }));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0));

const registry = new DiagramRegistry();
await registry.refresh();

// Editors often write a file in several steps; wait for the burst to settle.
const debounceMs = 120;
let timer: NodeJS.Timeout | undefined;
let changed = new Set<string>();

watch(config.docsRoot, { recursive: true }, (_event, filename) => {
  if (!filename?.endsWith('.d2')) return;
  changed.add(filename);
  clearTimeout(timer);
  timer = setTimeout(() => {
    const files = [...changed];
    changed = new Set();
    // One diagram file changed → recompile just it; a partial or several → all.
    const single = files.length === 1 && !files[0].split(/[/\\]/).at(-1)?.startsWith('_');
    void registry.refresh(single ? files[0] : undefined);
  }, debounceMs);
});

const server = createViewerServer(registry);
// A second copy (port taken) must exit, not keep watching and compiling in the background.
server.on('error', (error) => {
  console.error(error.message);
  process.exit(1);
});
server.listen(config.port, config.host, () => {
  console.log(`Orkult diagram viewer: http://${config.host}:${config.port}`);
  console.log(`Watching ${config.docsRoot}`);
});
