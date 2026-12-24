import 'reflect-metadata';
import { randomBytes, webcrypto } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as x509 from '@peculiar/x509';

x509.cryptoProvider.set(webcrypto as Crypto);

const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
const DAY_MS = 24 * 60 * 60 * 1000;
const AUTHORITY_DAYS = 3650;
const PIECE_DAYS = 397;
/** The clock of a container may be a little behind. */
const EARLIER_MS = 60 * 60 * 1000;

/** Who has a certificate made by this authority is one of us. */
export type Authority = { certificate: x509.X509Certificate; key: CryptoKey };

export async function newAuthority(): Promise<Authority> {
  const keys = await webcrypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify']);
  const certificate = await x509.X509CertificateGenerator.createSelfSigned({
    serialNumber: newSerial(),
    name: 'CN=Orkult authority of this computer',
    ...lasting(AUTHORITY_DAYS),
    signingAlgorithm: ALGORITHM,
    keys,
    extensions: [
      new x509.BasicConstraintsExtension(true, 0, true),
      new x509.KeyUsagesExtension(
        x509.KeyUsageFlags.keyCertSign | x509.KeyUsageFlags.cRLSign,
        true,
      ),
      await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
    ],
  });
  return { certificate, key: keys.privateKey };
}

/** Keeps the authority for the next time. Its key makes new identities: it never leaves the folder. */
export async function keepAuthority(folder: string, authority: Authority): Promise<void> {
  write(folder, 'ca.pem', authority.certificate.toString('pem'));
  write(folder, 'ca-key.pem', await pemOf(authority.key));
}

export async function readAuthority(folder: string): Promise<Authority> {
  const key = await webcrypto.subtle.importKey(
    'pkcs8',
    x509.PemConverter.decodeFirst(readFileSync(join(folder, 'ca-key.pem'), 'utf8')),
    ALGORITHM,
    true,
    ['sign'],
  );
  return {
    certificate: new x509.X509Certificate(readFileSync(join(folder, 'ca.pem'), 'utf8')),
    key,
  };
}

/**
 * Makes the named piece a certificate and the key that proves it, and leaves them in the folder
 * as INTERNAL_TLS expects them. The piece answers at its own name, inside Docker, and at this
 * computer.
 */
export async function giveIdentity(
  folder: string,
  authority: Authority,
  name: string,
): Promise<void> {
  const keys = await webcrypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify']);
  const certificate = await x509.X509CertificateGenerator.create({
    serialNumber: newSerial(),
    subject: `CN=${name}`,
    issuer: authority.certificate.subject,
    ...lasting(PIECE_DAYS),
    signingAlgorithm: ALGORITHM,
    publicKey: keys.publicKey,
    signingKey: authority.key,
    extensions: [
      new x509.BasicConstraintsExtension(false, undefined, true),
      new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
      new x509.ExtendedKeyUsageExtension([
        x509.ExtendedKeyUsage.serverAuth,
        x509.ExtendedKeyUsage.clientAuth,
      ]),
      new x509.SubjectAlternativeNameExtension([
        { type: 'dns', value: name },
        { type: 'dns', value: 'localhost' },
        { type: 'ip', value: '127.0.0.1' },
      ]),
      await x509.AuthorityKeyIdentifierExtension.create(authority.certificate),
    ],
  });
  const [cert, key] = [certificate.toString('pem'), await pemOf(keys.privateKey)];
  write(folder, 'ca.pem', authority.certificate.toString('pem'));
  write(folder, 'key.pem', key);
  // Kafka and Cassandra read the two as one file.
  write(folder, 'identity.pem', `${key}\n${cert}\n`);
  // Last: a run that falls halfway leaves no certificate, and the next one starts over.
  write(folder, 'cert.pem', cert);
}

function lasting(days: number) {
  const now = Date.now();
  return { notBefore: new Date(now - EARLIER_MS), notAfter: new Date(now + days * DAY_MS) };
}

/** Starts with a zero bit: a serial number is never negative. */
function newSerial(): string {
  const bytes = randomBytes(16);
  bytes.writeUInt8(bytes.readUInt8(0) & 0x7f, 0);
  return bytes.toString('hex');
}

async function pemOf(key: CryptoKey): Promise<string> {
  return x509.PemConverter.encode(await webcrypto.subtle.exportKey('pkcs8', key), 'PRIVATE KEY');
}

function write(folder: string, file: string, text: string): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, file), text, { mode: 0o600 });
}
