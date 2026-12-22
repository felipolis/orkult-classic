import { status } from '@grpc/grpc-js';

const REFUSALS: unknown[] = [status.INVALID_ARGUMENT, status.PERMISSION_DENIED];

/**
 * The answer, or nothing when the service refused: a value that cannot be one, typed or forged,
 * or something this role may not do.
 */
export async function unlessRefused<Result>(call: Promise<Result>): Promise<Result | undefined> {
  try {
    return await call;
  } catch (error) {
    if (REFUSALS.includes((error as { code?: unknown }).code)) return undefined;
    throw error;
  }
}
