import type { Type } from '@nestjs/common';

/** How the health check reaches one of the service's databases. */
export abstract class DatabaseProbe {
  abstract readonly name: string;
  abstract ping(): Promise<void>;
}

/** Every database of the service, so the health check is given them as one class. */
export class DatabaseProbes {
  constructor(readonly all: readonly DatabaseProbe[]) {}
}

/** A module that opens a database and provides a probe for it under its own token. */
export type DatabaseModule = Type & { readonly probe: abstract new () => DatabaseProbe };
