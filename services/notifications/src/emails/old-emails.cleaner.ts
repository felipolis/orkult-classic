import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { EmailsRepository } from './emails.repository.js';

const HOUR_MS = 60 * 60 * 1000;

@Injectable()
export class OldEmailsCleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private cleaning?: Repetition;

  constructor(private readonly emails: EmailsRepository) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat(OldEmailsCleaner.name, HOUR_MS, () => this.emails.forgetOld());
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }
}
