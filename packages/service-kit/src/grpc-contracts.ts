import type { ServiceDefinition } from '@grpc/grpc-js';

/**
 * Hands the generated contracts to Nest, which looks services up by full name,
 * such as "grpc.health.v1.Health". Each call already carries that name in its path.
 */
export function packageDefinitionOf(contracts: ServiceDefinition[]) {
  return Object.fromEntries(contracts.map((contract) => [serviceNameOf(contract), contract]));
}

export function packagesOf(contracts: ServiceDefinition[]): string[] {
  const names = contracts.map((contract) =>
    serviceNameOf(contract).split('.').slice(0, -1).join('.'),
  );
  // Nest starts a package once for each time it is listed.
  return [...new Set(names)];
}

function serviceNameOf(contract: ServiceDefinition): string {
  const name = Object.values(contract)[0]?.path.split('/')[1];
  if (!name) throw new Error('A gRPC contract needs at least one call');
  return name;
}
