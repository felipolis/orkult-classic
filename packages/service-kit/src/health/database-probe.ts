/** How the health check reaches the service's own database. */
export abstract class DatabaseProbe {
  abstract readonly name: string;
  abstract ping(): Promise<void>;
}
