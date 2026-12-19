import 'server-only';
import { type ServiceDefinition, status } from '@grpc/grpc-js';
import { type Calls, connectTo } from '@orkult/contracts/calls';

const DEADLINE_MS = 5_000;

/**
 * The answer, or `instead` when the service refused the request as invalid: an id that cannot be
 * one, typed into an address or forged in a form, or a field that breaks the rules.
 */
export async function unlessInvalid<Result, Instead>(
  call: Promise<Result>,
  instead: Instead,
): Promise<Result | Instead> {
  try {
    return await call;
  } catch (error) {
    if ((error as { code?: unknown }).code === status.INVALID_ARGUMENT) return instead;
    throw error;
  }
}

/** A service whose connection opens on the first use and is shared by everyone. */
export function lazyService<Server>(
  contract: ServiceDefinition,
  address: () => string,
): () => Calls<Server> {
  let calls: Calls<Server> | undefined;
  return () => {
    calls ??= connectTo<Server>(contract, address(), DEADLINE_MS).calls;
    return calls;
  };
}
