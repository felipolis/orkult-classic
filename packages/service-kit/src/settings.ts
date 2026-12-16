import { z } from 'zod';

/** Reads settings from the environment, and stops the service right away when one is missing or wrong. */
export function readSettings<Shape extends z.ZodRawShape>(shape: Shape) {
  const result = z.object(shape).safeParse(process.env);
  if (!result.success) {
    throw new Error(`Invalid settings:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
