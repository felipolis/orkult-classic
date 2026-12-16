// The Orkult system as data: pieces (nodes), the groups they sit in, and the
// flows that move between them. The viewer draws and animates only this.

export type Lang = 'ts';

export type NodeKind =
  | 'client' // the site, the moderation panel and the apps' frame
  | 'edge' // the single door: gateway, API, limits
  | 'service' // our microservices
  | 'queue' // Kafka and what feeds it
  | 'store' // databases
  | 'cache' // Redis
  | 'search' // OpenSearch
  | 'files' // S3 API
  | 'infra' // ready-made support pieces (e-mail)
  | 'external'; // outside services the site talks to

/** Screen column, left to right: who asks → the door → our code → data → outside. */
export type Column = 'clients' | 'edge' | 'services' | 'data' | 'outside';

export interface NodeGroup {
  readonly id: string;
  readonly label: string;
  readonly column: Column;
}

export interface SystemNode {
  readonly id: string;
  readonly label: string;
  /** Technology in one phrase, at most 24 characters: "TypeScript", "Envoy", "Cassandra 5". */
  readonly tech: string;
  readonly kind: NodeKind;
  readonly lang?: Lang;
  readonly group: string;
  /** Up to three short facts, e.g. "banco: Cassandra", "escuta: Kafka". */
  readonly lines: readonly string[];
}

/** What travels on a step, and how it is drawn. */
export type StepKind =
  | 'request' // a call that waits for an answer (HTTP, GraphQL, gRPC)
  | 'response' // the answer coming back
  | 'event' // published to Kafka
  | 'consume' // read from Kafka by a listener
  | 'write' // stored in a database, cache, index or bucket
  | 'read' // read from a database, cache, index or bucket
  | 'stream' // pieces arriving over time (SSE)
  | 'compute'; // work handed to a worker or a scheduled job

export type Cell = string | number | boolean | null;

/** What visibly changes inside the target piece when the packet arrives. */
export type Effect =
  | { readonly type: 'row'; readonly table: string; readonly row: Readonly<Record<string, Cell>> }
  | { readonly type: 'delete'; readonly table: string; readonly key: string }
  | {
      readonly type: 'append';
      readonly topic: string;
      readonly partition: number;
      readonly offset: number;
      readonly key?: string;
    }
  | {
      readonly type: 'cache';
      readonly key: string;
      readonly op: 'set' | 'get' | 'incr' | 'del' | 'expire' | 'push';
      readonly value?: string;
    }
  | { readonly type: 'index'; readonly index: string; readonly doc: string }
  | { readonly type: 'file'; readonly bucket: string; readonly key: string; readonly size?: string }
  | { readonly type: 'checks'; readonly checks: readonly string[] }
  | { readonly type: 'crypto'; readonly op: string; readonly note: string };

export interface Step<Id extends string = string> {
  /** Needed only when another step waits on this one. */
  readonly id?: string;
  readonly from: Id;
  readonly to: Id;
  readonly kind: StepKind;
  /**
   * Starts a new chapter of the story here: a plain title such as "Entrar pela
   * portaria" or "Avisar os amigos". Steps after it belong to it. The first
   * step of every flow opens one.
   */
  readonly chapter?: string;
  /** Short name drawn next to the packet: "POST /scraps", "scraps.sent". */
  readonly label: string;
  /** One didactic sentence in Portuguese: what happens and why. */
  readonly detail: string;
  /** Steps that must arrive first. Default: the previous step. [] starts with the flow. */
  readonly after?: readonly string[];
  /** Time the target spends working before the next step leaves, in ms. Default 260. */
  readonly work?: number;
  /** Example content of the packet. */
  readonly payload?: unknown;
  readonly effect?: Effect;
}

export type FlowDomain =
  | 'accounts'
  | 'profile'
  | 'friends'
  | 'scraps'
  | 'messages'
  | 'communities'
  | 'media'
  | 'updates'
  | 'search'
  | 'chat'
  | 'events'
  | 'moderation'
  | 'apps'
  | 'resilience';

export interface Flow<Id extends string = string> {
  readonly id: string;
  readonly title: string;
  readonly domain: FlowDomain;
  /** One plain line for the picker, the question the flow answers: "O que acontece quando você deixa um recado?". */
  readonly teaser: string;
  /** Two or three sentences: who starts it and what comes out at the end. */
  readonly summary: string;
  readonly steps: readonly Step<Id>[];
}
