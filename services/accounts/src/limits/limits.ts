import { createHash } from 'node:crypto';
import { status } from '@grpc/grpc-js';
import { Injectable, Logger } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { Redis } from '@orkult/service-kit';

const MINUTE_S = 60;

// Counting and setting the end of the count happen together: a count without an end would
// block someone forever.
const COUNT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return count`;

export type Limit = { name: string; times: number; everySeconds: number };

/** Passwords tried on one account from one address. Getting it right starts the count again. */
export const PASSWORDS_FROM_ONE_PLACE: Limit = {
  name: 'passwords-from-one-place',
  times: 10,
  everySeconds: 15 * MINUTE_S,
};

/** Passwords tried on one account from anywhere, against someone who uses many addresses. */
export const PASSWORDS_FROM_ANYWHERE: Limit = {
  name: 'passwords-from-anywhere',
  times: 100,
  everySeconds: 15 * MINUTE_S,
};

/**
 * E-mails one mailbox may receive because somebody typed it in a form. Each form has its own
 * count: whoever uses up one cannot take the other away from the owner.
 */
const EMAILS_TO_ONE_MAILBOX: Limit = {
  name: 'emails-to-one-mailbox',
  times: 5,
  everySeconds: 60 * MINUTE_S,
};

/** E-mails asked for from one place, whoever they go to. */
const EMAILS_FROM_ONE_PLACE: Limit = {
  name: 'emails-from-one-place',
  times: 100,
  everySeconds: 60 * MINUTE_S,
};

/** Counts in Redis how many times something was tried. */
@Injectable()
export class Limits {
  private readonly logger = new Logger(Limits.name);

  constructor(private readonly redis: Redis) {}

  /**
   * Counts one more time and says whether it is still within the limit. It counts before
   * the attempt, so many at once cannot all pass by seeing the same old number.
   */
  async allows(limit: Limit, ...who: string[]): Promise<boolean> {
    try {
      const count = await this.redis.client.eval(COUNT, {
        keys: [keyOf(limit, who)],
        arguments: [String(limit.everySeconds)],
      });
      return Number(count) <= limit.times;
    } catch (error) {
      // Better to let people in than to close Orkult: Envoy still limits each address.
      this.logger.error(`Redis did not answer, so "${limit.name}" is off: ${error}`);
      return true;
    }
  }

  /** Counts one more e-mail, or refuses it. It may say so: the count is the same without an account. */
  async countEmail(
    form: 'sign-up' | 'reset-password',
    email: string,
    clientAddress: string,
  ): Promise<void> {
    // "ana+1@" and "ana+2@" usually reach the same mailbox.
    const mailbox = email.replace(/\+[^@]*@/, '@');
    const allowed =
      (await this.allows(EMAILS_FROM_ONE_PLACE, clientAddress)) &&
      (await this.allows(EMAILS_TO_ONE_MAILBOX, form, mailbox));
    if (!allowed) {
      throw new RpcException({ code: status.RESOURCE_EXHAUSTED, message: 'Too many e-mails' });
    }
  }

  async forget(limit: Limit, ...who: string[]): Promise<void> {
    await this.redis.client.del(keyOf(limit, who)).catch((error) => {
      this.logger.warn(`"${limit.name}" was not reset: ${error}`);
    });
  }
}

/** Nobody's e-mail or address is readable in Redis. */
function keyOf(limit: Limit, who: string[]): string {
  const hash = createHash('sha256').update(JSON.stringify(who)).digest('base64url');
  return `accounts:${limit.name}:${hash}`;
}
