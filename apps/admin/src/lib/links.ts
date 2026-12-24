/** The queues, as the address names them. */
export type QueueName = 'abertos' | 'meus' | 'decididos';

/** The two records: what was done to cases and apps, and who came in and who let them. */
export type RecordName = 'casos' | 'equipe';

export function queueLink(queue: QueueName, after?: string): string {
  return `/?${new URLSearchParams({ fila: queue, ...(after ? { depois: after } : {}) })}`;
}

/** A case; with what went wrong when it was not decided. */
export function caseLink(caseId: string, error?: string): string {
  return `/case?${new URLSearchParams({ id: caseId, ...(error ? { erro: error } : {}) })}`;
}

export function recordLink(record: RecordName, after?: string): string {
  return `/record?${new URLSearchParams({ de: record, ...(after ? { depois: after } : {}) })}`;
}

/** The apps waiting for the staff; with what was just done, or what went wrong. */
export function appsLink(answer?: { feito?: string; erro?: string; app?: string }): string {
  return withAnswer('/apps', answer);
}

/** The team; with what was just done, or about whom to confirm something. */
export function teamLink(answer?: { feito?: string; remover?: string; acesso?: string }): string {
  return withAnswer('/team', answer);
}

export function loginLink(): string {
  return '/login';
}

function withAnswer(page: string, answer?: Record<string, string>): string {
  const search = new URLSearchParams(answer);
  return search.size ? `${page}?${search}` : page;
}
