// One palette per theme, shared by the SVG map, the WebGL packets and the
// panels. Words for newcomers live here too, so every screen names things alike.
import type { Column, Lang, NodeKind, StepKind } from '../../model/schema.ts';

export type ThemeName = 'dark' | 'light';

interface Palette {
  /** Colour of each kind of packet. */
  step: Record<StepKind, string>;
  /** Accent of each kind of piece. */
  kind: Record<NodeKind, string>;
  lang: Record<Lang, string>;
  /** Page colour behind the packets, for the outline of their labels (WebGL cannot read CSS). */
  canvas: { surface: string };
  /** Packets glow on dark and sit on paper in light. */
  glow: boolean;
}

const PALETTES: Record<ThemeName, Palette> = {
  dark: {
    step: {
      request: '#38bdf8',
      response: '#4ade80',
      event: '#fbbf24',
      consume: '#fb923c',
      write: '#f472b6',
      read: '#a78bfa',
      stream: '#22d3ee',
      compute: '#e879f9',
    },
    kind: {
      client: '#7dd3fc',
      edge: '#38bdf8',
      service: '#93a4bd',
      queue: '#fbbf24',
      store: '#34d399',
      cache: '#f87171',
      search: '#facc15',
      files: '#2dd4bf',
      infra: '#94a3b8',
      external: '#cbd5e1',
    },
    lang: { ts: '#5b9bff' },
    canvas: { surface: '#0d121c' },
    glow: true,
  },
  light: {
    step: {
      request: '#0284c7',
      response: '#16a34a',
      event: '#d97706',
      consume: '#ea580c',
      write: '#db2777',
      read: '#7c3aed',
      stream: '#0891b2',
      compute: '#c026d3',
    },
    kind: {
      client: '#0284c7',
      edge: '#0369a1',
      service: '#64748b',
      queue: '#d97706',
      store: '#059669',
      cache: '#dc2626',
      search: '#ca8a04',
      files: '#0d9488',
      infra: '#64748b',
      external: '#475569',
    },
    lang: { ts: '#2563eb' },
    canvas: { surface: '#f7f8fb' },
    glow: false,
  },
};

export function paletteOf(theme: ThemeName): Palette {
  return PALETTES[theme];
}

export const LANG_NAMES: Record<Lang, string> = {
  ts: 'TypeScript',
};

export const KIND_NAMES: Record<NodeKind, string> = {
  client: 'site ou app',
  edge: 'porta de entrada',
  service: 'serviço do Orkult',
  queue: 'fila de eventos',
  store: 'banco de dados',
  cache: 'memória rápida',
  search: 'busca',
  files: 'arquivos',
  infra: 'peça de apoio',
  external: 'serviço de fora',
};

/** What a packet of each kind means, in plain words. */
export const STEP_NAMES: Record<StepKind, string> = {
  request: 'pedido',
  response: 'resposta',
  event: 'entra na fila',
  consume: 'sai da fila',
  write: 'grava',
  read: 'lê',
  stream: 'transmite',
  compute: 'trabalho pesado',
};

export const STEP_HINTS: Record<StepKind, string> = {
  request: 'uma peça pede algo a outra e espera a resposta',
  response: 'a resposta volta para quem pediu',
  event: 'um acontecimento é anotado na fila de eventos',
  consume: 'quem se interessa lê o acontecimento da fila, no seu ritmo',
  write: 'algo é guardado num banco, cache, índice ou arquivo',
  read: 'algo guardado é lido',
  stream: 'dados chegam aos pouquinhos, ao vivo',
  compute: 'um worker ou um job faz um trabalho mais demorado',
};

/** The five lanes, left to right: who asks → the door → our code → data → outside. */
export const LANES: Record<Column, { title: string; hint: string }> = {
  clients: { title: 'Quem usa', hint: 'o site, o painel e os apps' },
  edge: { title: 'Porta de entrada', hint: 'confere quem é você e o que pode' },
  services: { title: 'Serviços do Orkult', hint: 'cada um cuida de uma parte' },
  data: { title: 'Dados e fila', hint: 'onde tudo fica guardado' },
  outside: { title: 'Fora do Orkult', hint: 'e-mail e serviços de terceiros' },
};

export function accentOf(node: { kind: NodeKind; lang?: Lang }, theme: ThemeName): string {
  const palette = PALETTES[theme];
  return node.lang && (node.kind === 'service' || node.kind === 'client' || node.kind === 'edge')
    ? palette.lang[node.lang]
    : palette.kind[node.kind];
}

export function hexToNumber(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}
