#!/usr/bin/env node
// Persiste no Supabase uma campanha de VENDAS já criada na Meta (PAUSED), REUSANDO criativos
// vencedores existentes (SPEC §8 Onda 5). Diferenças vs. tráfego:
//   - objective = OUTCOME_SALES (validado);
//   - ad sets OMITEM destination_type (Meta v25 — em OUTCOME_SALES não se envia);
//   - NÃO insere criativos: cada ad referencia um creative já gravado (resolvido por meta_creative_id);
//     se algum criativo reusado não existir no banco, ABORTA (reuso exige criativo real).
// Revalida no servidor: status PAUSED e teto de orçamento. Upsert por meta_*_id → idempotente.
//
// Uso:
//   cat spec.json | node --env-file=.env.local scripts/persist-sales-campaign.mjs
//   node --env-file=.env.local scripts/persist-sales-campaign.mjs spec.json

import { readFile } from 'node:fs/promises';
import { getClientBySlug, insertRows, selectRows, logOperation } from './lib/supabase-rest.mjs';
import { assertWithinBudgetCap } from './lib/budget.mjs';
import { writeManifest } from './lib/manifest.mjs';

async function readInput() {
  const fileArg = process.argv[2];
  if (fileArg) return JSON.parse(await readFile(fileArg, 'utf8'));
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) throw new Error('Nenhuma entrada: passe um arquivo JSON ou via stdin.');
  return JSON.parse(raw);
}

function required(obj, field, ctx) {
  const v = obj?.[field];
  if (v === undefined || v === null || v === '') {
    throw new Error(`Campo obrigatório ausente: ${ctx}.${field}`);
  }
  return v;
}

function collectDailyBudgets(campaign, adSets) {
  if (Number.isInteger(campaign.daily_budget_cents)) return [campaign.daily_budget_cents];
  return adSets.map((s) => s.daily_budget_cents).filter((c) => Number.isInteger(c) && c > 0);
}

async function main() {
  const spec = await readInput();

  const clientSlug = required(spec, 'client_slug', 'spec');
  const campaign = required(spec, 'campaign', 'spec');
  const adSets = Array.isArray(spec.ad_sets) ? spec.ad_sets : [];
  const ads = Array.isArray(spec.ads) ? spec.ads : [];

  // ── Revalidações de segurança (abortam na dúvida) ──────────────────────────
  if (campaign.status !== 'PAUSED') {
    throw new Error(`Campanha de vendas deve nascer PAUSED (recebido: ${campaign.status}).`);
  }
  if (campaign.objective !== 'OUTCOME_SALES') {
    throw new Error(`Campanha de vendas exige objective OUTCOME_SALES (recebido: ${campaign.objective}).`);
  }
  // Em OUTCOME_SALES o destination_type é OMITIDO (Meta v25). Recusa se vier preenchido.
  for (const s of adSets) {
    if (s.destination_type != null && s.destination_type !== '') {
      throw new Error(`OUTCOME_SALES: omita destination_type no ad set "${s.name ?? s.key}".`);
    }
  }

  const client = await getClientBySlug(clientSlug);
  assertWithinBudgetCap(client.daily_budget_cap_cents, collectDailyBudgets(campaign, adSets));
  required(campaign, 'meta_campaign_id', 'campaign');

  // ── Reuso de criativos: resolver meta_creative_id → id interno (todos devem existir) ──
  const reusedMetaIds = [...new Set(ads.map((a) => a.creative_meta_id).filter(Boolean).map(String))];
  if (reusedMetaIds.length === 0) {
    throw new Error('Campanha de vendas reusa criativos: nenhum creative_meta_id informado nos ads.');
  }
  const creativeRows = await selectRows('creatives', {
    meta_creative_id: `in.(${reusedMetaIds.join(',')})`,
    client_id: `eq.${client.id}`,
  }, { columns: 'id,meta_creative_id' });
  const creativeIdByMeta = new Map(
    (Array.isArray(creativeRows) ? creativeRows : []).map((c) => [String(c.meta_creative_id), c.id]),
  );
  const missing = reusedMetaIds.filter((m) => !creativeIdByMeta.has(m));
  if (missing.length) {
    throw new Error(`Criativos reusados inexistentes para ${clientSlug}: ${missing.join(', ')} — abortando.`);
  }

  // ── 1. Campanha ────────────────────────────────────────────────────────────
  const [campaignRow] = await insertRows(
    'campaigns',
    {
      client_id: client.id,
      meta_campaign_id: String(campaign.meta_campaign_id),
      name: required(campaign, 'name', 'campaign'),
      objective: 'OUTCOME_SALES',
      budget_mode: campaign.budget_mode ?? 'ABO',
      daily_budget_cents: campaign.daily_budget_cents ?? null,
      status: 'PAUSED',
      special_ad_categories: campaign.special_ad_categories ?? [],
      raw_spec: campaign.raw_spec ?? campaign,
    },
    { onConflict: 'meta_campaign_id', merge: true },
  );

  // ── 2. Ad sets (sem destination_type) ──────────────────────────────────────
  const adSetIdByKey = {};
  for (const s of adSets) {
    const [row] = await insertRows(
      'ad_sets',
      {
        campaign_id: campaignRow.id,
        meta_ad_set_id: String(required(s, 'meta_ad_set_id', 'ad_set')),
        name: required(s, 'name', 'ad_set'),
        optimization_goal: s.optimization_goal ?? null,
        billing_event: s.billing_event ?? null,
        destination_type: null, // OUTCOME_SALES: omitido por contrato
        targeting: s.targeting ?? null,
        daily_budget_cents: s.daily_budget_cents ?? null,
        advantage_audience: s.advantage_audience ?? null,
        advantage_placements: s.advantage_placements ?? null,
        raw_spec: s.raw_spec ?? s,
      },
      { onConflict: 'meta_ad_set_id', merge: true },
    );
    adSetIdByKey[s.key ?? s.meta_ad_set_id] = row.id;
  }

  // ── 3. Anúncios reusando criativos existentes ──────────────────────────────
  for (const a of ads) {
    const creativeId = creativeIdByMeta.get(String(required(a, 'creative_meta_id', 'ad')));
    await insertRows(
      'ads',
      {
        ad_set_id: adSetIdByKey[a.ad_set_key] ?? null,
        creative_id: creativeId ?? null,
        meta_ad_id: String(required(a, 'meta_ad_id', 'ad')),
        name: a.name ?? null,
        status: 'PAUSED',
        effective_status: a.effective_status ?? null,
        raw_spec: a.raw_spec ?? a,
      },
      { onConflict: 'meta_ad_id', merge: true },
    );
  }

  // ── 4. Auditoria + manifest ────────────────────────────────────────────────
  await logOperation({
    clientId: client.id,
    entityType: 'campaign',
    entityId: campaignRow.id,
    action: 'create',
    actor: 'skill:create-sales',
    summary: `Campanha de vendas PAUSED "${campaignRow.name}" (reusa ${reusedMetaIds.length} criativos, ${ads.length} ads)`,
    details: { meta_campaign_id: campaignRow.meta_campaign_id, client_slug: clientSlug, reused_creatives: reusedMetaIds },
  });

  const result = {
    client_id: client.id,
    campaign_id: campaignRow.id,
    meta_campaign_id: campaignRow.meta_campaign_id,
    objective: 'OUTCOME_SALES',
    ad_set_ids: Object.values(adSetIdByKey),
    reused_creative_ids: [...creativeIdByMeta.values()],
    ad_count: ads.length,
    status: 'PAUSED',
  };
  const manifestPath = await writeManifest('sales', { spec, result });
  process.stdout.write(JSON.stringify({ ...result, manifest: manifestPath }) + '\n');
}

main().catch((err) => {
  process.stderr.write(`[persist-sales-campaign] ${err.message}\n`);
  process.exit(1);
});
