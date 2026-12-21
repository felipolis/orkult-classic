import type { ReportedKind } from './reasons.ts';

/** The page "denunciar abuso" of something, or its answer once sent. */
export function reportLink(kind: ReportedKind, id: string, { sent = false } = {}): string {
  const search = new URLSearchParams({ kind, id, ...(sent ? { sent: '1' } : {}) });
  return `/report?${search}`;
}

/** Where the TAC of 2008 sends whoever wants to report a crime on the Internet. */
export const SAFERNET_LINK = 'https://new.safernet.org.br/denuncie';
