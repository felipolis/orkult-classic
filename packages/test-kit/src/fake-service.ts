import {
  type handleUnaryCall,
  Server,
  ServerCredentials,
  type ServiceDefinition,
  type UntypedServiceImplementation,
} from '@grpc/grpc-js';
import type { Calls } from '@orkult/contracts/calls';

type Answer = (request: unknown) => unknown;

/**
 * Another service, played by the test: each call is answered by the function of the same
 * name, and a call without one fails as if that service were down.
 */
export async function startFakeService<Contract>(
  contract: ServiceDefinition,
  answers: Partial<Calls<Contract>>,
) {
  const played = answers as Record<string, Answer | undefined>;
  const answer =
    (name: string): handleUnaryCall<unknown, unknown> =>
    (call, callback) => {
      Promise.resolve()
        .then(() => {
          const play = played[name];
          if (!play) throw new Error(`${name} is not played by this test`);
          return play(call.request);
        })
        .then((response) => callback(null, response), callback);
    };
  const handlers: UntypedServiceImplementation = Object.fromEntries(
    Object.keys(contract).map((name) => [name, answer(name)]),
  );
  const server = new Server();
  server.addService(contract, handlers);
  const port = await new Promise<number>((resolve, reject) =>
    server.bindAsync('127.0.0.1:0', ServerCredentials.createInsecure(), (error, bound) =>
      error ? reject(error) : resolve(bound),
    ),
  );
  return {
    address: `127.0.0.1:${port}`,
    stop: () => new Promise<void>((resolve) => server.tryShutdown(() => resolve())),
  };
}
