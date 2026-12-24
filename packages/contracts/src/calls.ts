import { Client, type handleUnaryCall, Metadata, type ServiceDefinition } from '@grpc/grpc-js';
import { grpcClientCredentials, readIdentity } from '@orkult/identity';

/** The calls of a contract as plain functions: a request goes in, a promise of the response comes out. */
export type Calls<Server> = {
  [Method in keyof Server as string extends Method
    ? never
    : Method]: Server[Method] extends handleUnaryCall<infer Request, infer Response>
    ? (request: Request) => Promise<Response>
    : never;
};

/** Without this limit, it can take two minutes to notice that a service is back. */
const MAX_RECONNECT_WAIT_MS = 2_000;

/**
 * Calls a service that answers at this address, which goes by name, never by number, where they
 * speak encrypted: a certificate is checked by its name. Nobody waits longer than the deadline.
 */
export function connectTo<Server>(
  contract: ServiceDefinition,
  address: string,
  deadlineMs: number,
  identity = readIdentity(),
): { calls: Calls<Server>; close(): void } {
  const client = new Client(address, grpcClientCredentials(identity), {
    'grpc.max_reconnect_backoff_ms': MAX_RECONNECT_WAIT_MS,
  });
  const calls = Object.entries(contract).map(([name, method]) => [
    name,
    (request: unknown) =>
      new Promise((resolve, reject) => {
        client.makeUnaryRequest(
          method.path,
          method.requestSerialize,
          method.responseDeserialize,
          request,
          new Metadata(),
          { deadline: Date.now() + deadlineMs },
          (error, response) => (error ? reject(error) : resolve(response)),
        );
      }),
  ]);
  return { calls: Object.fromEntries(calls), close: () => client.close() };
}

/** A service whose connection opens on the first use and is shared by everyone after. */
export function lazyConnection<Server>(
  contract: ServiceDefinition,
  address: () => string,
  deadlineMs: number,
): () => Calls<Server> {
  let calls: Calls<Server> | undefined;
  return () => {
    calls ??= connectTo<Server>(contract, address(), deadlineMs).calls;
    return calls;
  };
}
