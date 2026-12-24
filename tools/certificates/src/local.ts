import { createHash, X509Certificate } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  type Authority,
  giveIdentity,
  keepAuthority,
  newAuthority,
  readAuthority,
} from './authority.ts';

const ROOT = join(import.meta.dirname, '../../..');
const IDENTITIES = join(ROOT, 'infra/local/identities');
const SITES = ['web', 'admin'];
/** The ready-made pieces, by their names in compose.yaml. */
const READY_MADE = [
  'envoy',
  'postgres',
  'cassandra',
  'redis',
  'kafka',
  'debezium',
  'opensearch',
  'seaweedfs',
  'mailpit',
];
/** A certificate this close to its end is made anew. */
const RENEWED_BEFORE_MS = 60 * 24 * 60 * 60 * 1000;

/**
 * Leaves in infra/local/identities a certificate for each piece that runs on this computer. What
 * is still good stays, so only the first run, or a new service, makes anything. Returns a mark of
 * the certificates of the ready-made pieces, which only read them when they start.
 */
export async function prepareIdentities(): Promise<string> {
  const authority = await ourAuthority();
  for (const name of [...readdirSync(join(ROOT, 'services')), ...SITES, ...READY_MADE]) {
    const folder = join(IDENTITIES, name);
    if (isStillGood(join(folder, 'cert.pem'), authority)) continue;
    rmSync(join(folder, 'cert.pem'), { force: true });
    await giveIdentity(folder, authority, name);
  }
  const mark = createHash('sha256');
  for (const name of READY_MADE) mark.update(readFileSync(join(IDENTITIES, name, 'cert.pem')));
  return mark.digest('hex').slice(0, 16);
}

async function ourAuthority(): Promise<Authority> {
  const folder = join(IDENTITIES, 'authority');
  if (['ca.pem', 'ca-key.pem'].every((file) => existsSync(join(folder, file)))) {
    const kept = await readAuthority(folder);
    if (kept.certificate.notAfter.getTime() - Date.now() > RENEWED_BEFORE_MS) return kept;
  }
  const authority = await newAuthority();
  await keepAuthority(folder, authority);
  return authority;
}

function isStillGood(file: string, { certificate: issuer }: Authority): boolean {
  if (!existsSync(file)) return false;
  const certificate = new X509Certificate(readFileSync(file));
  return (
    certificate.verify(new X509Certificate(issuer.toString('pem')).publicKey) &&
    certificate.validToDate.getTime() - Date.now() > RENEWED_BEFORE_MS
  );
}
