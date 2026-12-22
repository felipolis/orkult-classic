import 'server-only';
import { headers } from 'next/headers';

/** Who is asking. Envoy writes it last; anything before it was made up by the visitor. */
export async function clientAddress(): Promise<string> {
  const forwarded = (await headers()).get('x-forwarded-for') ?? '';
  return forwarded.split(',').at(-1)?.trim() ?? '';
}
