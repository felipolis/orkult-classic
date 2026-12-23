import { readIdentity } from '@orkult/identity';
import { z } from 'zod';

/** Reads settings from the environment, and stops the service right away when one is missing or wrong. */
export function readSettings<Shape extends z.ZodRawShape>(shape: Shape) {
  const result = z.object(shape).safeParse(process.env);
  if (!result.success) {
    throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}

/** Postgres says at the end that it is encrypted, and that the name of the server is checked. */
const ENCRYPTED = /^(https|rediss):|[?&]sslmode=verify-full(&|$)/;

/**
 * The address of a database, or of another server the services keep things in. Where they speak
 * encrypted, a connection in the open is a mistake in the settings.
 */
export function storeUrl(protocol: RegExp) {
  return z
    .url({ protocol })
    .refine(
      (url) => !readIdentity() || ENCRYPTED.test(url),
      'must be encrypted: INTERNAL_TLS is on',
    );
}
