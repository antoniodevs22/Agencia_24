import { describe, expect, it } from 'vitest';
// @ts-expect-error — script de runtime em ESM puro (.mjs), sem .d.ts; testamos o comportamento.
import { buildFunnelEvents, safeRatio, FUNNEL_STEPS } from '../scripts/lib/funnel.mjs';

// Funil de 7 etapas com CVR por etapa (SPEC §6 / ADR-0025). CVR como fração; dinheiro em centavos.
describe('safeRatio', () => {
  it('calcula a razão arredondada a 6 casas', () => {
    expect(safeRatio(150, 10000)).toBe(0.015);
    expect(safeRatio(8, 150)).toBeCloseTo(0.053333, 6);
  });

  it('retorna null quando o denominador é 0/ausente ou valores não-finitos', () => {
    expect(safeRatio(10, 0)).toBeNull();
    expect(safeRatio(10, null as unknown as number)).toBeNull();
    expect(safeRatio(null as unknown as number, 100)).toBeNull();
  });
});

describe('buildFunnelEvents', () => {
  const counts = {
    impression: 10000,
    link_click: 180,
    landing_page_view: 150,
    view_content: 120,
    add_to_cart: 30,
    initiate_checkout: 12,
    purchase: 8,
  };

  it('emite SEMPRE as 7 etapas na ordem canônica (critério de aceite da Onda 4)', () => {
    const rows = buildFunnelEvents({ level: 'campaign', counts });
    expect(rows).toHaveLength(7);
    expect(rows.map((r: { event_type: string }) => r.event_type)).toEqual(FUNNEL_STEPS);
    expect(rows.map((r: { step_order: number }) => r.step_order)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('calcula CVR a partir da etapa anterior e do topo', () => {
    const rows = buildFunnelEvents({ level: 'campaign', counts });
    expect(rows[0].cvr_from_prev).toBeNull(); // impression é o topo
    expect(rows[0].cvr_from_top).toBeNull();
    expect(rows[2].cvr_from_prev).toBeCloseTo(150 / 180, 6); // LPV a partir de link_click
    expect(rows[2].cvr_from_top).toBe(0.015); // LPV a partir de impressions
    expect(rows[6].cvr_from_top).toBeCloseTo(8 / 10000, 6); // purchase / impressions
  });

  it('atribui receita apenas à etapa purchase e calcula custo por evento', () => {
    const rows = buildFunnelEvents({ level: 'campaign', counts, spendCents: 4500, valueCents: 19600 });
    expect(rows[6].value_cents).toBe(19600);
    expect(rows[0].value_cents).toBeNull();
    expect(rows[2].cost_per_event_cents).toBe(Math.round(4500 / 150)); // gasto / LPV
    expect(rows[6].cost_per_event_cents).toBe(Math.round(4500 / 8)); // gasto / purchase
  });

  it('trata contagens ausentes como null sem quebrar as 7 etapas', () => {
    const rows = buildFunnelEvents({ level: 'ad', counts: { impression: 100, link_click: 5 } });
    expect(rows).toHaveLength(7);
    expect(rows[6].count).toBeNull();
    expect(rows[6].cvr_from_prev).toBeNull();
    expect(rows[1].cvr_from_top).toBe(0.05);
  });
});
