// Starts what Orkult runs on and leaves it ready: databases, topics, tables and the
// connectors that watch them. Every step may run again over what is already there.
import { execFileSync, execSync } from 'node:child_process';

const COMPOSE = ['compose', '-f', 'infra/compose.yaml'];

function compose(...args: string[]): void {
  execFileSync('docker', [...COMPOSE, ...args], { stdio: 'inherit' });
}

/** SeaweedFS's own console, which talks to it directly, without keys. */
function weedShell(command: string): string {
  return execFileSync('docker', [...COMPOSE, 'exec', '-T', 'seaweedfs', 'weed', 'shell'], {
    input: `${command}\n`,
    encoding: 'utf8',
  });
}

compose(
  'up',
  '--detach',
  '--wait',
  'postgres',
  'cassandra',
  'redis',
  'kafka',
  'debezium',
  'mailpit',
  'seaweedfs',
);
// Envoy only reads its settings when it starts.
compose('up', '--detach', '--force-recreate', '--no-deps', 'envoy');

compose('exec', 'postgres', 'sh', '/usr/local/bin/create-databases');
compose('exec', 'kafka', 'sh', '/usr/local/bin/create-topics');
// The bucket of the profile photos, which anyone may read but only Perfil may write; and the
// bucket of the albums, which nobody reads without an address signed by Mídia.
const buckets = weedShell('s3.bucket.list');
for (const bucket of ['photos', 'media']) {
  if (!new RegExp(`\\b${bucket}\\b`).test(buckets)) weedShell(`s3.bucket.create -name ${bucket}`);
}
weedShell('s3.anonymous.set -bucket photos -access Read');
execSync('pnpm exec turbo run migrate', { stdio: 'inherit' });
compose('exec', 'debezium', 'sh', '/usr/local/bin/create-connectors');
