import { describe, expect, it } from 'vitest';
// @ts-expect-error — script de runtime em ESM puro (.mjs), sem .d.ts; testamos o comportamento.
import { evaluateActivation } from '../scripts/lib/activation.mjs';

// Guard de ativação (PAUSED → ACTIVE): aborta por padrão na dúvida (SPEC §11). A ativação é a
// única mutação que gera GASTO REAL, então cada invariante quebrada é um NO-GO.

const client = { id: 'c1', slug: 'cliente-exemplo', daily_budget_cap_cents: 5000 };
const campaign = {
  id: 'cmp1',
  client_id: 'c1',
  status: 'PAUSED',
  meta_campaign_id: '120000000000001',
  daily_budget_cents: null,
};
const adSets = [
  { id: 'as1', status: 'PAUSED', meta_ad_set_id: '120000000000002', daily_budget_cents: 4000 },
];
const ads = [{ id: 'ad1', status: 'PAUSED', meta_ad_id: '120000000000003' }];

function go(overrides: Record<string, unknown> = {}) {
  return evaluateActivation({
    client,
    campaign,
    adSets,
    ads,
    expected: { client_slug: 'cliente-exemplo', meta_campaign_id: '120000000000001' },
    ...overrides,
  });
}

describe('evaluateActivation', () => {
  it('libera (GO) quando tudo está válido e lista os alvos', () => {
    const r = go();
    expect(r.ok).toBe(true);
    expect(r.reasons).toEqual([]);
    expect(r.targets.campaign).toBe('120000000000001');
    expect(r.targets.ad_sets).toEqual(['120000000000002']);
    expect(r.targets.ads).toEqual(['120000000000003']);
  });

  it('NO-GO se a campanha não está PAUSED (idempotência: não reativa)', () => {
    const r = go({ campaign: { ...campaign, status: 'ACTIVE' } });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/não está PAUSED/);
  });

  it('NO-GO se o orçamento estoura o teto do cliente', () => {
    const r = go({ adSets: [{ ...adSets[0], daily_budget_cents: 9000 }] });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/excede o teto/);
  });

  it('NO-GO se a campanha não pertence ao cliente', () => {
    const r = go({ campaign: { ...campaign, client_id: 'outro' } });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/não pertence ao cliente/);
  });

  it('NO-GO se o cliente esperado diverge', () => {
    const r = go({ expected: { client_slug: 'outro-cliente' } });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/cliente diverge/);
  });

  it('NO-GO se a campanha está vazia (sem ad sets ou sem ads)', () => {
    expect(go({ adSets: [] }).ok).toBe(false);
    expect(go({ ads: [] }).ok).toBe(false);
  });

  it('NO-GO se faltar meta_campaign_id', () => {
    const r = go({ campaign: { ...campaign, meta_campaign_id: null } });
    expect(r.ok).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/sem meta_campaign_id/);
  });
});
