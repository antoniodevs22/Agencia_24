import { describe, expect, it } from 'vitest';
// @ts-expect-error — script de runtime em ESM puro (.mjs), sem .d.ts; testamos o comportamento.
import { assertWithinBudgetCap } from '../scripts/lib/budget.mjs';

// Guarda de orçamento: dinheiro em centavos inteiros; na dúvida, aborta (SPEC §11).
describe('assertWithinBudgetCap', () => {
  it('aceita total dentro do teto e retorna a soma', () => {
    expect(assertWithinBudgetCap(5000, [2000, 3000])).toBe(5000);
  });

  it('rejeita total acima do teto', () => {
    expect(() => assertWithinBudgetCap(5000, [3000, 3000])).toThrow(/excede o teto/);
  });

  it('rejeita orçamento não-inteiro ou <= 0 (sem confiar no cliente)', () => {
    expect(() => assertWithinBudgetCap(5000, [0])).toThrow(/inválido/);
    expect(() => assertWithinBudgetCap(5000, [10.5])).toThrow(/inválido/);
  });

  it('rejeita teto inválido', () => {
    expect(() => assertWithinBudgetCap(-1, [100])).toThrow(/Teto de orçamento inválido/);
  });
});
