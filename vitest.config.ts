import { defineConfig } from 'vitest/config';

// Configuração raiz do Vitest. A pirâmide de testes (SPEC §11) concentra unit na lógica PURA
// (domain/application): scripts/lib, packages/lp-render/src e os módulos puros do Nexus/observability.
// Coverage (Onda 11, ADR-0023) é ESCOPADO a essas libs — UI/infra têm integração/e2e, não unit — e
// tem threshold que BLOQUEIA o CI se a lógica de negócio regredir.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.{test,spec}.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.next/**', 'venv/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'lcov'],
      // Conta só a lógica pura testável por unit (evita penalizar UI/infra de I/O).
      include: [
        'scripts/lib/budget.mjs',
        'scripts/lib/funnel.mjs',
        'scripts/lib/daily-summary.mjs',
        'scripts/lib/activation.mjs',
        'scripts/lib/top-creatives.mjs',
        'scripts/lib/watch-phases.mjs',
        'scripts/lib/verdict.mjs',
        'packages/lp-render/src/edit.ts',
        'packages/lp-render/src/sections.ts',
        'packages/lp-render/src/serialize.ts',
        'packages/lp-render/src/theme.ts',
        'web/lib/nexus/skills.ts',
        'web/lib/nexus/memory.ts',
        'web/lib/nexus/loop.ts',
        'web/lib/nexus/review-frame.ts',
        'web/lib/nexus/live-review.ts',
        'web/lib/observability/logger.ts',
      ],
      thresholds: { lines: 80, functions: 80, statements: 80, branches: 70 },
    },
  },
});
