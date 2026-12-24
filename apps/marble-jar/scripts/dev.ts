// The site of the studio and its apps (Astro, port 4703) and the server of Xis ou Bola (port 4705), together,
// each restarting itself when its code changes; stopping one stops both.
import { type ChildProcess, spawn } from 'node:child_process';

const children: ChildProcess[] = [
  spawn('pnpm', ['exec', 'astro', 'dev'], { stdio: 'inherit', shell: true }),
  spawn(process.execPath, ['--watch', 'src/apps/xis-ou-bola/server/main.ts'], { stdio: 'inherit' }),
];

function stop(code: number): void {
  for (const child of children) child.kill();
  process.exit(code);
}

for (const child of children) child.on('exit', (code) => stop(code ?? 1));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
