import { setTimeout as wait } from 'node:timers/promises';
import { Logger } from '@nestjs/common';

export type Repetition = { stop(): Promise<void> };

/** Runs a task again and again, resting between one run and the next. A failure is logged and the next run goes on. */
export function repeat(
  name: string,
  restMs: number,
  /** A long task looks at the signal, so stopping does not wait for all of it. */
  task: (stopping: AbortSignal) => Promise<void>,
): Repetition {
  const logger = new Logger(name);
  const stopping = new AbortController();

  async function run(): Promise<void> {
    while (!stopping.signal.aborted) {
      await task(stopping.signal).catch((error) => logger.error(error));
      await wait(restMs, undefined, { signal: stopping.signal }).catch(() => {});
    }
  }

  const running = run();
  return {
    async stop() {
      stopping.abort();
      await running;
    },
  };
}
