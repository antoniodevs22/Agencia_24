import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Monorepo: fixa a raiz de tracing no repo (há outros lockfiles no $HOME do dev).
  outputFileTracingRoot: repoRoot,
  // @template/lp-render exporta TS cru (exports → src/index.ts); o Next precisa transpilá-lo.
  transpilePackages: ['@template/lp-render'],
  // O lint roda como step próprio (`npm run lint`, ESLint flat); não duplicar no build.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
