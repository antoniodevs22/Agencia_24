// Sinks de persistência do evento NO-PII: D1 (local ao edge) + espelho no Supabase via REST.
// Ambos idempotentes por event_id (lp_events.event_id é unique). Best-effort no Supabase: a falha do
// espelho não invalida a resposta ao cliente (o D1 já guardou).

import type { Env } from './types';
import type { LpEventRow } from './event';

const D1_INSERT = `insert or ignore into lp_events
  (event_id, landing_page_id, event_type, utm_source, utm_medium, utm_campaign, utm_content,
   utm_term, country, value_cents, currency, has_email, has_phone)
  values (?,?,?,?,?,?,?,?,?,?,?,?,?)`;

/** Grava no D1 (se houver binding). INSERT OR IGNORE → re-envio do mesmo event_id é no-op. */
export async function writeD1(env: Env, row: LpEventRow): Promise<boolean> {
  if (!env.TRACK_DB) return false;
  await env.TRACK_DB.prepare(D1_INSERT)
    .bind(
      row.event_id,
      row.landing_page_id,
      row.event_type,
      row.utm_source,
      row.utm_medium,
      row.utm_campaign,
      row.utm_content,
      row.utm_term,
      row.country,
      row.value_cents,
      row.currency,
      row.has_email ? 1 : 0,
      row.has_phone ? 1 : 0,
    )
    .run();
  return true;
}

/**
 * Espelha no Supabase lp_events via REST + service_role (RLS deny-by-default). Idempotente por
 * event_id (Prefer: resolution=ignore-duplicates). Lança em erro HTTP para o caller logar/observar.
 */
export async function mirrorToSupabase(env: Env, row: LpEventRow): Promise<void> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return;
  const url = `${env.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/lp_events?on_conflict=event_id`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_SECRET_KEY,
      Authorization: `Bearer ${env.SUPABASE_SECRET_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'resolution=ignore-duplicates,return=minimal',
    },
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`supabase mirror falhou (${res.status}): ${detail.slice(0, 200)}`);
  }
}
