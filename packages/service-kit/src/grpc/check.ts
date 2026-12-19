import { status } from '@grpc/grpc-js';
import { RpcException } from '@nestjs/microservices';
import { z } from 'zod';

/** The largest bigint Postgres keeps. */
const MAX_BIGINT = 2n ** 63n - 1n;

/** The id of a row, such as a person or a group: a positive bigint, written as text to fit. */
export const databaseId = z
  .string()
  .refine((id) => /^[1-9]\d{0,18}$/.test(id) && BigInt(id) <= MAX_BIGINT);

/** The request as the schema reads it, or INVALID_ARGUMENT for the caller. */
export function check<Schema extends z.ZodType>(
  schema: Schema,
  request: unknown,
): z.output<Schema> {
  const result = schema.safeParse(request);
  if (result.success) return result.data;
  // Only the names of the fields: the values may be someone's password.
  const fields = result.error.issues.map((issue) => issue.path.join('.') || 'request').join(', ');
  refuse(`Invalid: ${fields}`);
}

export function refuse(message: string): never {
  throw new RpcException({ code: status.INVALID_ARGUMENT, message });
}
