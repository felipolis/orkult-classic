// Starts what Orkult runs on and leaves it ready: certificates, databases, topics, tables and
// the connectors that watch them. Every step may run again over what is already there.
import { execFileSync, execSync } from 'node:child_process';
import { prepareIdentities } from '../../tools/certificates/src/local.ts';

const COMPOSE = ['compose', '-f', 'infra/local/compose.yaml'];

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

process.env.CERTIFICATES_MARK = await prepareIdentities();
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
  'opensearch',
);
// Envoy only reads its settings when it starts.
compose('up', '--detach', '--force-recreate', '--no-deps', 'envoy');

compose('exec', 'postgres', 'sh', '/usr/local/bin/create-databases');
compose('exec', 'kafka', 'sh', '/usr/local/bin/create-topics');
// The buckets of the profile and community photos, which anyone may read but only Perfil and
// Comunidades write; and the bucket of the albums, which nobody reads without an address signed
// by Mídia.
const buckets = weedShell('s3.bucket.list');
for (const bucket of ['photos', 'community-photos', 'media']) {
  if (!new RegExp(`\\b${bucket}\\b`).test(buckets)) weedShell(`s3.bucket.create -name ${bucket}`);
}
for (const bucket of ['photos', 'community-photos']) {
  weedShell(`s3.anonymous.set -bucket ${bucket} -access Read`);
}
execSync('pnpm exec turbo run migrate --filter=./services/*', { stdio: 'inherit' });
compose('exec', 'debezium', 'sh', '/usr/local/bin/create-connectors');
