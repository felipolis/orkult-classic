/**
 * Nobody of the staff judges a case about themself, or one they reported. In a query on `cases`,
 * where the parameter is the id of whoever asks.
 */
export function uninvolved(staffId: string): string {
  return `(author_id IS DISTINCT FROM ${staffId}::bigint AND NOT EXISTS (
    SELECT FROM reports WHERE case_id = cases.id AND reporter_id = ${staffId}::bigint))`;
}
