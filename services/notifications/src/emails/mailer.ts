import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { readIdentity } from '@orkult/identity';
import { type Repetition, readSettings, repeat } from '@orkult/service-kit';
import { createTransport } from 'nodemailer';
import { z } from 'zod';
import { choiceOf } from '../settings/email-choices.js';
import {
  EmailsRepository,
  type Outcome,
  TO_ANYONE,
  type WaitingEmail,
} from './emails.repository.js';
import { addressHashOf, UnsubscribeLinks } from './unsubscribe.js';
import { isForStaff, type StopLink, writeEmail } from './write-email.js';

const SECOND_MS = 1_000;
const REST_MS = SECOND_MS;
const WORKERS = 4;
const SMTP_TIMEOUT_MS = 10 * SECOND_MS;
const FIRST_RETRY_MS = 5 * SECOND_MS;
const LONGEST_RETRY_MS = 15 * 60 * SECOND_MS;

/** Takes the waiting e-mails to the mail server, insisting when it fails. */
@Injectable()
export class Mailer implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(Mailer.name);
  private readonly settings = readSettings({
    SMTP_URL: z.url({ protocol: /^smtps?$/ }),
    MAIL_FROM: z.string().min(1),
    SITE_URL: z.url({ protocol: /^https?$/ }),
    PANEL_URL: z.url({ protocol: /^https?$/ }),
  });
  private readonly transport = createTransport({
    url: this.settings.SMTP_URL,
    // Where the services speak encrypted, no e-mail goes in the open: many carry a secret link.
    requireTLS: readIdentity() !== undefined,
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    socketTimeout: SMTP_TIMEOUT_MS,
  });
  private workers: Repetition[] = [];

  constructor(
    private readonly emails: EmailsRepository,
    private readonly links: UnsubscribeLinks,
  ) {}

  onApplicationBootstrap(): void {
    this.workers = Array.from({ length: WORKERS }, () =>
      repeat(Mailer.name, REST_MS, (stopping) => this.sendWaiting(stopping)),
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await Promise.all(this.workers.map((worker) => worker.stop()));
    this.transport.close();
  }

  private async sendWaiting(stopping: AbortSignal): Promise<void> {
    while (!stopping.aborted && (await this.emails.withNext((email) => this.send(email))));
  }

  private async send(email: WaitingEmail): Promise<Outcome> {
    const { eventId, kind, recipient, attempts, expired } = email;
    if (expired) {
      this.logger.warn(`E-mail ${eventId} (${kind}) was given up after ${attempts} attempts`);
      return { status: 'given up' };
    }
    const { SITE_URL, PANEL_URL } = this.settings;
    try {
      await this.transport.sendMail({
        from: this.settings.MAIL_FROM,
        to: { name: '', address: recipient },
        // If the service falls between sending and writing it down, the e-mail goes twice;
        // with the same id, most mailboxes show it once.
        messageId: `<${eventId}@${new URL(SITE_URL).hostname}>`,
        ...writeEmail(email, isForStaff(kind) ? PANEL_URL : SITE_URL, this.stopLinkOf(email)),
      });
      return { status: 'sent' };
    } catch (error) {
      const {
        responseCode = 0,
        command,
        code,
      } = error as {
        responseCode?: number;
        command?: string;
        code?: string;
      };
      // The mail server does not know this address. Anything else it refuses, such as our own
      // sender or password, is for us to fix: the e-mails wait.
      if (responseCode >= 500 && command === 'RCPT TO') {
        this.logger.error(`E-mail ${eventId} (${kind}) has an address that does not exist`);
        return { status: 'given up' };
      }
      const retryInMs = Math.min(FIRST_RETRY_MS * 2 ** attempts, LONGEST_RETRY_MS);
      this.logger.warn(
        `E-mail ${eventId} (${kind}) goes again in ${retryInMs} ms: ${responseCode || code || error}`,
      );
      return { retryInMs };
    }
  }

  /** E-mails one may turn off carry the link; those about the account do not. */
  private stopLinkOf({ kind, userId, recipient }: WaitingEmail): StopLink | undefined {
    const chosen = choiceOf(kind);
    if (chosen && userId) {
      return { token: this.links.tokenOf({ userId, kind: chosen.kind }), turnsOff: 'kind' };
    }
    if (TO_ANYONE.has(kind)) {
      const addressHash = addressHashOf(recipient);
      return { token: this.links.tokenOf({ addressHash }), turnsOff: 'address' };
    }
    return undefined;
  }
}
