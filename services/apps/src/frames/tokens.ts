import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { TOKEN_HOURS } from '@orkult/contracts/app-rules';
import { View } from '@orkult/contracts/apps';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';

/** Who uses which app, on whose page, until when: what a token says. */
export type Session = {
  appId: string;
  ownerId: string;
  viewerId: string;
  view: View;
  /** Unix milliseconds. */
  expiresAt: number;
};

const sessionSchema = z.object({
  appId: z.uuid(),
  ownerId: z.string(),
  viewerId: z.string(),
  view: z.union([z.literal(View.VIEW_CANVAS), z.literal(View.VIEW_PROFILE)]),
  expiresAt: z.number(),
});

/**
 * The tokens an app acts with, signed by Apps alone: the app can read one, never make one. Each
 * lasts an hour; the page opens the view again for a new one.
 */
@Injectable()
export class Tokens {
  private readonly key: Buffer;

  constructor() {
    const { APP_TOKEN_SECRET } = readSettings({
      APP_TOKEN_SECRET: z.string().min(32).optional(),
    });
    if (APP_TOKEN_SECRET) {
      this.key = Buffer.from(APP_TOKEN_SECRET);
    } else {
      // Enough on one computer; with more than one Apps, each needs the same secret.
      new Logger(Tokens.name).warn('APP_TOKEN_SECRET is not set: tokens last until a restart');
      this.key = randomBytes(32);
    }
  }

  make(session: Omit<Session, 'expiresAt'>, now = Date.now()): string {
    const body = Buffer.from(
      JSON.stringify({ ...session, expiresAt: now + TOKEN_HOURS * 60 * 60 * 1000 }),
    ).toString('base64url');
    return `${body}.${this.sign(body)}`;
  }

  /** What the token says, or null when it is not one of ours or its hour is over. */
  read(token: string, now = Date.now()): Session | null {
    const [body, signature, ...rest] = token.split('.');
    if (!body || !signature || rest.length > 0) return null;
    const expected = Buffer.from(this.sign(body));
    const given = Buffer.from(signature);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    let session: Session;
    try {
      session = sessionSchema.parse(JSON.parse(Buffer.from(body, 'base64url').toString()));
    } catch {
      return null;
    }
    return session.expiresAt > now ? session : null;
  }

  private sign(body: string): string {
    return createHmac('sha256', this.key).update(body).digest('base64url');
  }
}
