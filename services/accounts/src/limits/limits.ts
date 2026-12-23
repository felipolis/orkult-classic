import { status } from '@grpc/grpc-js';
import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { mailboxOf } from '@orkult/contracts/account-rules';
import { type Limit, Limits } from '@orkult/service-kit';

const MINUTE_S = 60;

// Without Redis these are off: better to let people in than to close Orkult, and Envoy still
// limits each address.

/** Passwords tried on one account from one address. Getting it right starts the count again. */
export const PASSWORDS_FROM_ONE_PLACE: Limit = {
  name: 'accounts:passwords-from-one-place',
  times: 10,
  everySeconds: 15 * MINUTE_S,
};

/** Passwords tried on one account from anywhere, against someone who uses many addresses. */
export const PASSWORDS_FROM_ANYWHERE: Limit = {
  name: 'accounts:passwords-from-anywhere',
  times: 100,
  everySeconds: 15 * MINUTE_S,
};

/**
 * E-mails one mailbox may receive because somebody typed it in a form. Each form has its own
 * count: whoever uses up one cannot take the other away from the owner.
 */
const EMAILS_TO_ONE_MAILBOX: Limit = {
  name: 'accounts:emails-to-one-mailbox',
  times: 5,
  everySeconds: 60 * MINUTE_S,
};

/** E-mails asked for from one place, whoever they go to. */
const EMAILS_FROM_ONE_PLACE: Limit = {
  name: 'accounts:emails-from-one-place',
  times: 100,
  everySeconds: 60 * MINUTE_S,
};

/** Addresses typed to be let ask someone to be friends: too few to find one by trying [inferred]. */
export const ADDRESSES_GUESSED: Limit = {
  name: 'accounts:addresses-guessed',
  times: 20,
  everySeconds: 24 * 60 * MINUTE_S,
  withoutRedis: 'refuse',
};

/** The e-mails that a form anyone can fill in makes Contas send. */
@Injectable()
export class EmailLimits {
  constructor(private readonly limits: Limits) {}

  /** Counts one more e-mail, or refuses it. It may say so: the count is the same without an account. */
  async count(
    form: 'sign-up' | 'reset-password' | 'contact',
    email: string,
    clientAddress: string,
  ): Promise<void> {
    const allowed =
      (await this.limits.allows(EMAILS_FROM_ONE_PLACE, clientAddress)) &&
      (await this.limits.allows(EMAILS_TO_ONE_MAILBOX, form, mailboxOf(email)));
    if (!allowed) {
      throw new RpcException({ code: status.RESOURCE_EXHAUSTED, message: 'Too many e-mails' });
    }
  }
}
