// Guard PURO de ativação de campanha (PAUSED → ACTIVE). Sem I/O: o chamador busca as linhas no
// banco e este módulo decide GO/NO-GO de forma determinística. Regra de Segurança (SPEC §11):
// "operações que mutam Meta/dinheiro abortam por padrão na dúvida". A ativação é a única mutação
// que gera GASTO REAL — por isso revalida identidade, estado e teto antes de liberar o flip.

import { assertWithinBudgetCap } from './budget.mjs';

/** Estado a partir do qual uma campanha pode ser ativada (idempotência: ACTIVE não reativa). */
export const ACTIVATABLE_FROM = 'PAUSED';

/** Soma os orçamentos diários relevantes sem dupla contagem (CBO no topo, ABO nos ad_sets). */
function collectDailyBudgets(campaign, adSets) {
  if (Number.isInteger(campaign?.daily_budget_cents) && campaign.daily_budget_cents > 0) {
    return [campaign.daily_budget_cents];
  }
  return adSets
    .map((s) => s?.daily_budget_cents)
    .filter((c) => Number.isInteger(c) && c > 0);
}

/**
 * Avalia se uma campanha pode ser ativada. NÃO toca a Meta nem o banco.
 * Retorna `{ ok, reasons, targets }`. `ok=false` ⇒ NO-GO: o chamador DEVE abortar e nunca
 * chamar a Meta. `targets` lista os meta_ids (campanha + ad sets + ads) a ligar quando GO.
 *
 * @param {object} input
 * @param {object} input.client    linha de clients (id, slug, daily_budget_cap_cents)
 * @param {object} input.campaign  linha de campaigns (id, client_id, status, meta_campaign_id, daily_budget_cents)
 * @param {object[]} [input.adSets] linhas de ad_sets da campanha (id, status, meta_ad_set_id, daily_budget_cents)
 * @param {object[]} [input.ads]    linhas de ads sob esses ad sets (id, status, meta_ad_id)
 * @param {object} [input.expected] reforço de identidade a conferir (client_slug, meta_campaign_id)
 */
export function evaluateActivation({ client, campaign, adSets = [], ads = [], expected = {} }) {
  const reasons = [];

  // ── Identidade: cliente certo, campanha do cliente, alvo esperado ──────────
  if (!client?.id) reasons.push('cliente inexistente');
  if (expected.client_slug && client?.slug !== expected.client_slug) {
    reasons.push(`cliente diverge do esperado (${client?.slug ?? '∅'} ≠ ${expected.client_slug})`);
  }
  if (!campaign?.id) reasons.push('campanha inexistente');
  if (campaign && client && campaign.client_id !== client.id) {
    reasons.push('campanha não pertence ao cliente');
  }
  if (
    expected.meta_campaign_id &&
    String(campaign?.meta_campaign_id ?? '') !== String(expected.meta_campaign_id)
  ) {
    reasons.push('meta_campaign_id diverge do esperado');
  }

  // ── Estado: precisa estar PAUSED e ter id externo para agir ───────────────
  if (campaign && campaign.status !== ACTIVATABLE_FROM) {
    reasons.push(`campanha não está PAUSED (status=${campaign.status ?? '∅'})`);
  }
  if (campaign && !campaign.meta_campaign_id) reasons.push('campanha sem meta_campaign_id');

  // ── Não ligar campanha vazia ──────────────────────────────────────────────
  if (adSets.length === 0) reasons.push('campanha sem ad sets');
  if (ads.length === 0) reasons.push('campanha sem ads');

  // ── Teto de orçamento revalidado no servidor (nunca confiar no cliente) ────
  if (client) {
    try {
      assertWithinBudgetCap(client.daily_budget_cap_cents, collectDailyBudgets(campaign ?? {}, adSets));
    } catch (err) {
      reasons.push(err.message);
    }
  }

  // ── Alvos a ligar na Meta (só os que existem como id externo) ─────────────
  const targets = {
    campaign: campaign?.meta_campaign_id ? String(campaign.meta_campaign_id) : null,
    ad_sets: adSets.map((s) => s?.meta_ad_set_id).filter(Boolean).map(String),
    ads: ads.map((a) => a?.meta_ad_id).filter(Boolean).map(String),
  };

  return { ok: reasons.length === 0, reasons, targets };
}
