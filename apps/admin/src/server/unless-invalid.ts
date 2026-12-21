import { status } from '@grpc/grpc-js';

/** The answer, or nothing when the service refused an id that cannot be one. */
export async function unlessInvalid<Result>(call: Promise<Result>): Promise<Result | undefined> {
  try {
    return await call;
  } catch (error) {
    if ((error as { code?: unknown }).code === status.INVALID_ARGUMENT) return undefined;
    throw error;
  }
}
