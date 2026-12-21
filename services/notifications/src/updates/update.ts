import { createHash } from 'node:crypto';
import type { Update } from '@orkult/contracts/notifications';
import { z } from 'zod';

/** "até 10 por vez, das últimas 24 h, mais novas primeiro" (Help 60966, 2008). */
export const UPDATES_PER_PAGE = 10;

/** What an update says, as kept in each copy: the closed list of kinds of the Help of 2008. */
export type What = NonNullable<Update['what']>;

const whatSchema: z.ZodType<What> = z.discriminatedUnion('$case', [
  z.object({
    $case: z.literal('photos'),
    value: z.object({ albumId: z.string(), albumTitle: z.string(), count: z.number() }),
  }),
  z.object({
    $case: z.literal('video'),
    value: z.object({ videoId: z.string(), title: z.string() }),
  }),
  z.object({
    $case: z.literal('profile'),
    value: z.object({
      tab: z.string(),
      fields: z.array(z.object({ name: z.string(), values: z.array(z.string()) })),
    }),
  }),
  z.object({ $case: z.literal('status'), value: z.object({ html: z.string() }) }),
  z.object({ $case: z.literal('testimonial'), value: z.object({ authorId: z.string() }) }),
  z.object({
    $case: z.literal('going'),
    value: z.object({ eventId: z.string(), title: z.string() }),
  }),
  z.object({
    $case: z.literal('app'),
    value: z.object({ appId: z.string(), appTitle: z.string(), title: z.string() }),
  }),
]);

export function writeWhat(what: What): string {
  return JSON.stringify(what);
}

/** Undefined for a kind this version does not know, or a row spoiled: left out, not shown wrong. */
export function readWhat(text: string): What | undefined {
  try {
    const parsed = whatSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A version 7 uuid that starts with the moment of the update and ends with a hash of what made
 * it: the same event, read twice, makes the very same update, and so the very same copies.
 */
export function updateIdOf(at: Date, ...madeBy: string[]): string {
  const time = at.getTime().toString(16).padStart(12, '0').slice(-12);
  const hash = createHash('sha256').update(madeBy.join(':')).digest('hex');
  const variant = ((Number.parseInt(hash.slice(15, 16), 16) & 0x3) | 0x8).toString(16);
  return [
    time.slice(0, 8),
    time.slice(8, 12),
    `7${hash.slice(0, 3)}`,
    `${variant}${hash.slice(3, 6)}`,
    hash.slice(6, 18),
  ].join('-');
}

/** The moment, in milliseconds, written in the first 48 bits of the id. */
export function updateAt(updateId: string): number {
  return Number.parseInt(updateId.replaceAll('-', '').slice(0, 12), 16);
}
