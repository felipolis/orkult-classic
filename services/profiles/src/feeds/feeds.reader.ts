import {
  Injectable,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { type Repetition, repeat } from '@orkult/service-kit';
import { FeedsService } from './feeds.service.js';

const MINUTE_MS = 60 * 1000;

/** Reads again, about once a day, every feed whose day has passed: one at a time, each by one copy. */
@Injectable()
export class FeedsReader implements OnApplicationBootstrap, OnApplicationShutdown {
  private reading?: Repetition;

  constructor(private readonly feeds: FeedsService) {}

  onApplicationBootstrap(): void {
    this.reading = repeat(FeedsReader.name, MINUTE_MS, (stopping) => this.readDue(stopping));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.reading?.stop();
  }

  async readDue(stopping?: AbortSignal): Promise<void> {
    while (!stopping?.aborted && (await this.feeds.readNext()));
  }
}
