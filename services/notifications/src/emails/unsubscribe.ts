import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { mailboxOf } from '@orkult/contracts/account-rules';
import { readSettings } from '@orkult/service-kit';
import { z } from 'zod';
import { type ChosenKind, choiceOf } from '../settings/email-choices.js';

/** What a link turns off: a kind of e-mail for a person, or every e-mail to an address. */
export type Unsubscribe = { userId: string; kind: ChosenKind } | { addressHash: Buffer };

/** Of the mailbox: whoever wants no more e-mails gets none at "ana+1@" either. */
export function addressHashOf(address: string): Buffer {
  return createHash('sha256').update(mailboxOf(address)).digest();
}

/** The signed links at the end of the e-mails: each works only for what it says, as sent. */
@Injectable()
export class UnsubscribeLinks {
  private readonly secret = readSettings({
    UNSUBSCRIBE_SECRET: z.string().min(32),
  }).UNSUBSCRIBE_SECRET;

  tokenOf(what: Unsubscribe): string {
    const payload =
      'kind' in what
        ? `u.${what.userId}.${what.kind}`
        : `a.${what.addressHash.toString('base64url')}`;
    return `${payload}.${this.signatureOf(payload).toString('base64url')}`;
  }

  /** Undefined for a token that was changed or made up. */
  read(token: string): Unsubscribe | undefined {
    const cut = token.lastIndexOf('.');
    if (cut < 0) return undefined;
    const payload = token.slice(0, cut);
    const given = Buffer.from(token.slice(cut + 1), 'base64url');
    const expected = this.signatureOf(payload);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return undefined;
    const [type, value = '', kind = ''] = payload.split('.');
    if (type === 'a') return { addressHash: Buffer.from(value, 'base64url') };
    const known = choiceOf(kind);
    return type === 'u' && /^\d+$/.test(value) && known
      ? { userId: value, kind: known.kind }
      : undefined;
  }

  private signatureOf(payload: string): Buffer {
    return createHmac('sha256', this.secret).update(payload).digest();
  }
}
