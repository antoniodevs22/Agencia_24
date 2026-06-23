// Fan-out server-side para CAPI (Meta), GA4 e Google Ads. BEST-EFFORT e pós-resposta (waitUntil):
// nunca bloqueia nem derruba o /e. Os tokens por destino vivem em segredos/cofre RLS-locked (fase
// posterior — SPEC §8 Onda 10), por isso aqui é um ponto de extensão: sem config → no-op.
//
// IMPORTANTE: o fan-out recebe a linha JÁ NO-PII; CAPI exige dados de usuário HASHEADOS (SHA-256).
// Como ainda não há tokens configurados, mantemos os destinos como stubs explícitos e documentados
// em vez de enviar dados — evita vazamento acidental antes da fase de cofre.

import type { Env } from './types';
import type { LpEventRow } from './event';

export interface FanoutResult {
  capi: 'skipped' | 'sent';
  ga4: 'skipped' | 'sent';
  google_ads: 'skipped' | 'sent';
}

/**
 * Encaminha o evento aos destinos configurados. Hoje todos retornam 'skipped' até a fase de cofre de
 * segredos por LP. A assinatura já é a definitiva para a evolução não quebrar o index.
 */
export async function fanout(_env: Env, _row: LpEventRow): Promise<FanoutResult> {
  // Pontos de extensão (cada um ativado quando seu segredo existir no cofre RLS-locked):
  //  - Meta CAPI:   POST graph.facebook.com/<dataset>/events  (user_data hasheado)
  //  - GA4 MP:      POST google-analytics.com/mp/collect       (measurement_id + api_secret)
  //  - Google Ads:  enhanced conversions via API                (customer_id + conversion_action)
  return { capi: 'skipped', ga4: 'skipped', google_ads: 'skipped' };
}
