import { X509Certificate } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PeerCertificate } from 'node:tls';

/** What a piece shows the others to prove who it is, and what it checks them with. */
export type Identity = {
  /** The name in its certificate, such as "accounts". */
  name: string;
  /** The authority whose certificates are believed: ours, and no other. */
  ca: Buffer;
  cert: Buffer;
  key: Buffer;
};

/**
 * The identity of this process, from INTERNAL_TLS: the folder with its ca.pem, cert.pem and
 * key.pem, or "off" for a computer where everything runs alone. There is no default: a server
 * where the setting was forgotten stops instead of talking in the open.
 */
export function readIdentity(setting = process.env.INTERNAL_TLS): Identity | undefined {
  if (!setting) {
    throw new Error('INTERNAL_TLS is missing: the folder of the certificates, or "off"');
  }
  if (setting === 'off') return undefined;
  const [ca, cert, key] = ['ca.pem', 'cert.pem', 'key.pem'].map((file) =>
    readFileSync(join(setting, file)),
  ) as [Buffer, Buffer, Buffer];
  const name = /^CN=(.+)$/m.exec(new X509Certificate(cert).subject)?.[1];
  if (!name) throw new Error(`The certificate in ${setting} has no name`);
  return { name, ca, cert, key };
}

/** The name in the certificate of whoever is on the other side. */
export function nameIn(certificate: PeerCertificate | undefined): string | undefined {
  const name = certificate?.subject?.CN;
  return typeof name === 'string' ? name : undefined;
}
