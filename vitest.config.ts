import { defineConfig } from 'vitest/config';

// Onda 0: configuração raiz do Vitest. A pirâmide de testes (SPEC §11) vive em
// `domain/` e `application/` de cada pacote; o glob abaixo coleta `*.test.ts`
// onde quer que apareçam à medida que as ondas avançarem.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['**/*.{test,spec}.{ts,tsx}'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/.next/**', 'venv/**'],
  },
});
