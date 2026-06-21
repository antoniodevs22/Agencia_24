#!/usr/bin/env node
// Persiste no Supabase a hierarquia de uma campanha de tráfego JÁ criada na Meta (PAUSED).
// Entrada: JSON (arg de caminho OU stdin) montado pela skill `create-traffic-...` após o MCP da Meta.
// Escreve campaigns/ad_sets/creatives/ads (upsert por meta_*_id → idempotente) + operation_logs,
// e grava o manifest final. Revalida no servidor: status PAUSED e teto de orçamento (SPEC §11).
//
// Uso:
//   node --env-file=.env.local scripts/persist-traffic-campaign.mjs spec.json
//   cat spec.json | node --env-file=.env.local scripts/persist-traffic-campaign.mjs

import { readFile } from 'node:fs/promises';
import { getClientBySlug, insertRows, logOperation } from './lib/supabase-rest.mjs';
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

/** Soma os orçamentos diários relevantes sem dupla contagem (CBO no topo, ABO nos ad_sets). */
function collectDailyBudgets(campaign, adSets) {
  if (Number.isInteger(campaign.daily_budget_cents)) return [campaign.daily_budget_cents];
  return adSets.map((s) => s.daily_budget_cents).filter((c) => Number.isInteger(c) && c > 0);
}

async function main() {
  const spec = await readInput();

  const clientSlug = required(spec, 'client_slug', 'spec');
  const campaign = required(spec, 'campaign', 'spec');
  const adSets = Array.isArray(spec.ad_sets) ? spec.ad_sets : [];
  const creatives = Array.isArray(spec.creatives) ? spec.creatives : [];
  const ads = Array.isArray(spec.ads) ? spec.ads : [];

  // ── Revalidações de segurança (abortam na dúvida) ──────────────────────────
  if (campaign.status !== 'PAUSED') {
    throw new Error(`Campanha deve nascer PAUSED (recebido: ${campaign.status}).`);
  }
  const client = await getClientBySlug(clientSlug);
  assertWithinBudgetCap(client.daily_budget_cap_cents, collectDailyBudgets(campaign, adSets));

  required(campaign, 'meta_campaign_id', 'campaign');

  // ── 1. Campanha ────────────────────────────────────────────────────────────
  const [campaignRow] = await insertRows(
    'campaigns',
    {
      client_id: client.id,
      meta_campaign_id: String(campaign.meta_campaign_id),
      name: required(campaign, 'name', 'campaign'),
      objective: required(campaign, 'objective', 'campaign'),
      budget_mode: campaign.budget_mode ?? 'ABO',
      daily_budget_cents: campaign.daily_budget_cents ?? null,
      status: 'PAUSED',
      special_ad_categories: campaign.special_ad_categories ?? [],
      raw_spec: campaign.raw_spec ?? campaign,
    },
    { onConflict: 'meta_campaign_id', merge: true },
  );

  // ── 2. Ad sets (key → id) ──────────────────────────────────────────────────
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
        destination_type: s.destination_type ?? null,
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

  // ── 3. Criativos (key → id) ────────────────────────────────────────────────
  const creativeIdByKey = {};
  for (const c of creatives) {
    const [row] = await insertRows(
      'creatives',
      {
        client_id: client.id,
        meta_creative_id: String(required(c, 'meta_creative_id', 'creative')),
        angle: c.angle ?? null,
        headline: c.headline ?? null,
        primary_text: c.primary_text ?? null,
        description: c.description ?? null,
        call_to_action_type: c.call_to_action_type ?? null,
        link_url: c.link_url ?? null,
        image_url: c.image_url ?? null,
        page_id: c.page_id ?? null,
        generated_image_id: c.generated_image_id ?? null,
        raw_spec: c.raw_spec ?? c,
      },
      { onConflict: 'meta_creative_id', merge: true },
    );
    creativeIdByKey[c.key ?? c.meta_creative_id] = row.id;
  }

  // ── 4. Anúncios (ligam ad_set + creative) ──────────────────────────────────
  for (const a of ads) {
    await insertRows(
      'ads',
      {
        ad_set_id: adSetIdByKey[a.ad_set_key] ?? null,
        creative_id: creativeIdByKey[a.creative_key] ?? null,
        meta_ad_id: String(required(a, 'meta_ad_id', 'ad')),
        name: a.name ?? null,
        status: 'PAUSED',
        effective_status: a.effective_status ?? null,
        raw_spec: a.raw_spec ?? a,
      },
      { onConflict: 'meta_ad_id', merge: true },
    );
  }

  // ── 5. Auditoria + manifest ────────────────────────────────────────────────
  await logOperation({
    clientId: client.id,
    entityType: 'campaign',
    entityId: campaignRow.id,
    action: 'create',
    actor: 'skill:create-traffic',
    summary: `Campanha PAUSED "${campaignRow.name}" (${adSets.length} ad sets, ${ads.length} ads)`,
    details: { meta_campaign_id: campaignRow.meta_campaign_id, client_slug: clientSlug },
  });

  const result = {
    client_id: client.id,
    campaign_id: campaignRow.id,
    meta_campaign_id: campaignRow.meta_campaign_id,
    ad_set_ids: Object.values(adSetIdByKey),
    creative_ids: Object.values(creativeIdByKey),
    ad_count: ads.length,
    status: 'PAUSED',
  };
  const manifestPath = await writeManifest('traffic', { spec, result });
  process.stdout.write(JSON.stringify({ ...result, manifest: manifestPath }) + '\n');
}

main().catch((err) => {
  process.stderr.write(`[persist-traffic-campaign] ${err.message}\n`);
  process.exit(1);
});
