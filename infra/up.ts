// Starts what Orkult runs on and leaves it ready: databases, topics, tables and the
// connectors that watch them. Every step may run again over what is already there.
import { execFileSync, execSync } from 'node:child_process';

function compose(...args: string[]): void {
  execFileSync('docker', ['compose', '-f', 'infra/compose.yaml', ...args], { stdio: 'inherit' });
}

compose('up', '--detach', '--wait', 'postgres', 'redis', 'kafka', 'debezium', 'mailpit');
// Envoy only reads its settings when it starts.
compose('up', '--detach', '--force-recreate', '--no-deps', 'envoy');

compose('exec', 'postgres', 'sh', '/usr/local/bin/create-databases');
compose('exec', 'kafka', 'sh', '/usr/local/bin/create-topics');
execSync('pnpm exec turbo run migrate', { stdio: 'inherit' });
compose('exec', 'debezium', 'sh', '/usr/local/bin/create-connectors');
