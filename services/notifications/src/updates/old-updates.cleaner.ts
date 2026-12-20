import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { UpdatesRepository } from './updates.repository.js';

const HOUR_MS = 60 * 60 * 1000;

@Injectable()
export class OldUpdatesCleaner implements OnApplicationBootstrap, OnApplicationShutdown {
  private cleaning?: Repetition;

  constructor(private readonly updates: UpdatesRepository) {}

  onApplicationBootstrap(): void {
    this.cleaning = repeat(OldUpdatesCleaner.name, HOUR_MS, () => this.updates.forgetOld());
  }

  async onApplicationShutdown(): Promise<void> {
    await this.cleaning?.stop();
  }
}
