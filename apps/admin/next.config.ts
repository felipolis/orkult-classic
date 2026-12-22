import type { NextConfig } from 'next';

export default {
  transpilePackages: ['@orkult/ui'],
  poweredByHeader: false,
  agentRules: false,
  devIndicators: false,
  experimental: {
    agentUpgrade: false,
    // TypeScript 7 has no JavaScript API, so the build calls its command instead.
    useTypeScriptCli: true,
  },
} satisfies NextConfig;
