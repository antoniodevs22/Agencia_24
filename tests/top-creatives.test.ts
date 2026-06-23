import { describe, expect, it } from 'vitest';
// @ts-expect-error — script de runtime em ESM puro (.mjs), sem .d.ts; testamos o comportamento.
import { rankCreativesByPurchases } from '../scripts/lib/top-creatives.mjs';

// Reuso de vencedores na campanha de vendas: ranqueia criativos por COMPRAS reais (SPEC §8 Onda 5).

const adToCreative = new Map<string, { meta_creative_id: string; angle: string }>([
  ['ad_a', { meta_creative_id: 'cr_autoridade', angle: 'autoridade' }],
  ['ad_b', { meta_creative_id: 'cr_dor', angle: 'dor' }],
  ['ad_c', { meta_creative_id: 'cr_oferta', angle: 'oferta' }],
  ['ad_a2', { meta_creative_id: 'cr_autoridade', angle: 'autoridade' }], // mesmo criativo, outro ad
]);

describe('rankCreativesByPurchases', () => {
  it('soma compras por criativo e ordena desc', () => {
    const ranked = rankCreativesByPurchases(
      [
        { meta_ad_id: 'ad_a', purchases: 3 },
        { meta_ad_id: 'ad_a2', purchases: 2 }, // soma 5 em cr_autoridade
        { meta_ad_id: 'ad_b', purchases: 4 },
        { meta_ad_id: 'ad_c', purchases: 1 },
      ],
      adToCreative,
    );
    expect(ranked.map((c: { meta_creative_id: string }) => c.meta_creative_id)).toEqual([
      'cr_autoridade',
      'cr_dor',
      'cr_oferta',
    ]);
    expect(ranked[0].purchases).toBe(5);
  });

  it('descarta criativos sem compra (não reusa palpite)', () => {
    const ranked = rankCreativesByPurchases(
      [
        { meta_ad_id: 'ad_a', purchases: 0 },
        { meta_ad_id: 'ad_b', purchases: 2 },
      ],
      adToCreative,
    );
    expect(ranked.map((c: { meta_creative_id: string }) => c.meta_creative_id)).toEqual(['cr_dor']);
  });

  it('ignora ads sem criativo mapeado', () => {
    const ranked = rankCreativesByPurchases(
      [{ meta_ad_id: 'ad_desconhecido', purchases: 99 }],
      adToCreative,
    );
    expect(ranked).toEqual([]);
  });

  it('respeita topN', () => {
    const ranked = rankCreativesByPurchases(
      [
        { meta_ad_id: 'ad_a', purchases: 3 },
        { meta_ad_id: 'ad_b', purchases: 2 },
        { meta_ad_id: 'ad_c', purchases: 1 },
      ],
      adToCreative,
      { topN: 2 },
    );
    expect(ranked).toHaveLength(2);
    expect(ranked.map((c: { meta_creative_id: string }) => c.meta_creative_id)).toEqual([
      'cr_autoridade',
      'cr_dor',
    ]);
  });
});
