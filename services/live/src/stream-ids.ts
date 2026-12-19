/** A Redis stream id, "milliseconds-sequence": newer ids sort after older ones. */
const STREAM_ID = /^(\d{1,15})-(\d{1,15})$/;

export type StreamId = { ms: bigint; sequence: bigint };

export function readStreamId(text: string | undefined): StreamId | undefined {
  const parts = text?.match(STREAM_ID);
  return parts ? { ms: BigInt(parts[1] ?? 0), sequence: BigInt(parts[2] ?? 0) } : undefined;
}

export function writeStreamId({ ms, sequence }: StreamId): string {
  return `${ms}-${sequence}`;
}

export function isAfter(a: StreamId, b: StreamId): boolean {
  return a.ms > b.ms || (a.ms === b.ms && a.sequence > b.sequence);
}

/** An id a little behind now, on Redis's clock: no notice still on its way is older than it. */
export function recentId(now: number, behindMs: number): StreamId {
  return { ms: BigInt(now - behindMs), sequence: 0n };
}
