// Seleção PURA dos criativos vencedores para reuso na campanha de VENDAS (SPEC §8 Onda 5).
// Sem I/O: o chamador agrega as compras por ad (de funnel_events level=ad) e o mapa ad→creative;
// este módulo ranqueia os criativos por total de compras. Determinístico (desempate estável).

/**
 * Ranqueia criativos por total de compras, somando as compras de todos os ads que usam cada
 * criativo. Só entram criativos com ≥1 compra (reusar vencedor real, não palpite).
 *
 * @param {{ meta_ad_id: string|number, purchases: number }[]} adPurchases compras por ad
 * @param {Map<string, { meta_creative_id?: string|number, angle?: string|null, headline?: string|null }>} adToCreative
 *        mapa meta_ad_id (string) → criativo do ad
 * @param {object} [opts]
 * @param {number} [opts.topN=3] quantos retornar
 * @returns {{ meta_creative_id: string, purchases: number, angle: string|null, headline: string|null }[]}
 */
export function rankCreativesByPurchases(adPurchases, adToCreative, { topN = 3 } = {}) {
  const byCreative = new Map();

  for (const row of adPurchases ?? []) {
    const adId = String(row?.meta_ad_id ?? '');
    const creative = adToCreative.get(adId);
    const creativeId = creative?.meta_creative_id;
    if (!creativeId) continue; // ad sem criativo mapeado → ignora

    const key = String(creativeId);
    const purchases = Number(row?.purchases) || 0;
    const prev = byCreative.get(key) ?? {
      meta_creative_id: key,
      purchases: 0,
      angle: creative.angle ?? null,
      headline: creative.headline ?? null,
    };
    prev.purchases += purchases;
    byCreative.set(key, prev);
  }

  return [...byCreative.values()]
    .filter((c) => c.purchases > 0)
    .sort(
      (a, b) =>
        b.purchases - a.purchases || a.meta_creative_id.localeCompare(b.meta_creative_id),
    )
    .slice(0, Math.max(0, topN));
}
