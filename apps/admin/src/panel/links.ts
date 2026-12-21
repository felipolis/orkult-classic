/** Where the panel lives on the site. */
export const PANEL_PATH = '/painel';

/** The queues, as the address names them. */
export type QueueName = 'abertos' | 'meus' | 'decididos';

/**
 * Plain links do not get the panel's path by themselves, as Next's links would: these give it.
 * A form's action adds it on its own; a redirect does not, when the form was sent without script.
 */
export function queueLink(queue: QueueName, after?: string): string {
  const search = new URLSearchParams({ fila: queue, ...(after ? { depois: after } : {}) });
  return `${PANEL_PATH}?${search}`;
}

export function caseLink(caseId: string): string {
  return `${PANEL_PATH}/case?id=${encodeURIComponent(caseId)}`;
}

export function auditLink(after?: string): string {
  return after ? `${PANEL_PATH}/audit?depois=${after}` : `${PANEL_PATH}/audit`;
}
