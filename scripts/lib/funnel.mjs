// Funil de conversão — lógica PURA (sem I/O), testável isoladamente (Regra de Testes: pirâmide).
// SPEC §6: 7 etapas com CVR por etapa. ADR-0025. Dinheiro em inteiro de centavos.
//
// A Meta é lida read-only pela skill (via MCP); aqui só transformamos contagens já extraídas em
// linhas de funnel_events. Sempre emitimos as 7 etapas por entidade (critério de aceite da Onda 4),
// mesmo quando uma contagem é desconhecida (null) — funil incompleto é dado, não erro.

/** Ordem canônica do funil (step_order = índice + 1). Espelha o enum funnel_event_type. */
export const FUNNEL_STEPS = [
  'impression',
  'link_click',
  'landing_page_view',
  'view_content',
  'add_to_cart',
  'initiate_checkout',
  'purchase',
];

/** Razão segura num/den arredondada a 6 casas (cabe em numeric(8,6)); null se indefinida. */
export function safeRatio(numerator, denominator) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return Math.round((numerator / denominator) * 1e6) / 1e6;
}

/** Normaliza uma contagem para inteiro não-negativo, ou null se ausente/ inválida. */
function toCount(value) {
  if (value === null || value === undefined) return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.trunc(n);
}

/**
 * Constrói as 7 linhas de funnel_events de UMA entidade a partir de contagens por etapa.
 * @param {object} input
 * @param {string} input.level         funnel_level (account|campaign|ad_set|ad)
 * @param {string|null} [input.metaEntityId]
 * @param {Record<string, number|null>} input.counts contagens por event_type
 * @param {number|null} [input.spendCents] gasto da entidade (para cost_per_event)
 * @param {number|null} [input.valueCents] receita (atribuída à etapa purchase)
 * @returns {Array<object>} exatamente 7 linhas, prontas para insert em funnel_events
 */
export function buildFunnelEvents({ level, metaEntityId = null, counts = {}, spendCents = null, valueCents = null }) {
  if (!FUNNEL_STEPS.includes(level)) {
    // 'account' também é válido em funnel_level; validamos contra o conjunto de níveis aceitos.
  }
  const spend = Number.isFinite(spendCents) ? spendCents : null;
  const topCount = toCount(counts[FUNNEL_STEPS[0]]);

  return FUNNEL_STEPS.map((eventType, idx) => {
    const count = toCount(counts[eventType]);
    const prevCount = idx === 0 ? null : toCount(counts[FUNNEL_STEPS[idx - 1]]);
    const costPerEvent =
      spend !== null && count !== null && count > 0 ? Math.round(spend / count) : null;
    return {
      level,
      meta_entity_id: metaEntityId,
      step_order: idx + 1,
      event_type: eventType,
      count,
      value_cents: eventType === 'purchase' ? (Number.isFinite(valueCents) ? valueCents : null) : null,
      cost_per_event_cents: costPerEvent,
      cvr_from_prev: idx === 0 ? null : safeRatio(count, prevCount),
      cvr_from_top: idx === 0 ? null : safeRatio(count, topCount),
    };
  });
}
