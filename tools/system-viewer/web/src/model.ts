// The model, indexed for the app.
import { domainLabels, flows } from '../../model/flows/index.ts';
import { glossary } from '../../model/glossary.ts';
import { groups, nodes } from '../../model/nodes.ts';
import { roles } from '../../model/roles.ts';
import type { Flow, NodeGroup, SystemNode } from '../../model/schema.ts';

export { domainLabels, flows, glossary, groups, nodes };

/** What a piece does, in plain words. */
export function roleOf(id: string): string {
  return (roles as Record<string, string>)[id] ?? '';
}

/** Where a newcomer should start, in reading order. */
export const starterFlowIds = ['create-account', 'send-scrap', 'add-friend'] as const;

export const nodeById: ReadonlyMap<string, SystemNode> = new Map(nodes.map((node) => [node.id, node]));
export const groupById: ReadonlyMap<string, NodeGroup> = new Map(groups.map((group) => [group.id, group]));
export const flowById: ReadonlyMap<string, Flow> = new Map(flows.map((flow) => [flow.id, flow]));

export function nodeOf(id: string): SystemNode {
  const node = nodeById.get(id);
  if (!node) throw new Error(`unknown node "${id}"`);
  return node;
}

/** Every pair of nodes some flow connects, for the "whole system" view. */
export const allLinks: readonly (readonly [string, string])[] = (() => {
  const seen = new Map<string, readonly [string, string]>();
  for (const flow of flows) {
    for (const step of flow.steps) {
      const key = linkKey(step.from, step.to);
      if (!seen.has(key)) seen.set(key, step.from < step.to ? [step.from, step.to] : [step.to, step.from]);
    }
  }
  return [...seen.values()];
})();

export function linkKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}
