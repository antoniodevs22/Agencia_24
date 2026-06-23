import { describe, expect, it } from 'vitest';
// @ts-expect-error — script de runtime em ESM puro (.mjs), sem .d.ts; testamos o comportamento.
import { aggregateAnalyses, utcDateString } from '../scripts/lib/daily-summary.mjs';

// Resumo diário: agrega TODAS as análises do dia em 1 estrutura determinística (ADR-0024).
describe('utcDateString', () => {
  it('formata uma data UTC como YYYY-MM-DD', () => {
    expect(utcDateString(new Date('2026-06-22T15:30:00Z'))).toBe('2026-06-22');
  });
});

describe('aggregateAnalyses', () => {
  it('conta vereditos e o que pede atenção', () => {
    const out = aggregateAnalyses(
      [
        { overall_verdict: 'healthy', objective: 'OUTCOME_TRAFFIC' },
        { overall_verdict: 'watch', objective: 'OUTCOME_TRAFFIC' },
        { overall_verdict: 'underperforming', objective: 'OUTCOME_SALES' },
        { overall_verdict: 'error', objective: 'OUTCOME_SALES' },
      ],
      '2026-06-22',
    );
    expect(out.analyses_count).toBe(4);
    expect(out.verdicts.healthy).toBe(1);
    expect(out.verdicts.watch).toBe(1);
    expect(out.needs_attention).toBe(3); // watch + underperforming + error
    expect(out.objectives.sort()).toEqual(['OUTCOME_SALES', 'OUTCOME_TRAFFIC']);
  });

  it('é seguro com lista vazia ou inválida', () => {
    const out = aggregateAnalyses([], '2026-06-22');
    expect(out.analyses_count).toBe(0);
    expect(out.needs_attention).toBe(0);
    expect(out.summary_date).toBe('2026-06-22');
    expect(aggregateAnalyses(null as unknown as [], '2026-06-22').analyses_count).toBe(0);
  });

  it('ignora vereditos desconhecidos sem quebrar', () => {
    const out = aggregateAnalyses([{ overall_verdict: 'bogus' }, {}], '2026-06-22');
    expect(out.analyses_count).toBe(2);
    expect(out.needs_attention).toBe(0);
  });
});
