import type { NextConfig } from 'next';
import { PANEL_PATH } from './src/panel/links.ts';

export default {
  // Envoy sends everything under this path here: the panel lives at the site's address.
  basePath: PANEL_PATH,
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
