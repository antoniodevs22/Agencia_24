#!/usr/bin/env node
// Seleciona os criativos VENCEDORES (mais compras) de um cliente para reuso na campanha de vendas
// (SPEC §8 Onda 5). READ-ONLY no banco: lê funnel_events (level=ad, event_type=purchase) das análises
// recentes, mapeia cada ad → criativo e ranqueia por total de compras. Imprime JSON em stdout.
//
// Uso:
//   node --env-file=.env.local scripts/select-top-creatives.mjs --client cliente-exemplo --top 3 [--lookback 14]

import { selectRows, getClientBySlug } from './lib/supabase-rest.mjs';
import { rankCreativesByPurchases } from './lib/top-creatives.mjs';

function parseArgs(argv) {
  const out = { top: 3, lookback: 14 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--client') out.client = argv[++i];
    else if (a === '--top') out.top = Number(argv[++i]);
    else if (a === '--lookback') out.lookback = Number(argv[++i]);
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.client || !/^[a-z0-9-]{1,64}$/.test(args.client)) {
    throw new Error(`--client <slug> inválido ou ausente: ${args.client}`);
  }
  const topN = Number.isInteger(args.top) && args.top > 0 ? args.top : 3;
  const lookback = Number.isInteger(args.lookback) && args.lookback > 0 ? args.lookback : 14;

  const client = await getClientBySlug(args.client);

  // 1. Análises recentes do cliente (janela de lookback de execuções).
  const analyses = await selectRows(
    'analyses',
    { client_id: `eq.${client.id}`, order: 'created_at.desc' },
    { columns: 'id', limit: lookback },
  );
  const analysisIds = (Array.isArray(analyses) ? analyses : []).map((a) => a.id);
  if (analysisIds.length === 0) {
    process.stdout.write(JSON.stringify({ client_slug: args.client, top: [], reason: 'sem análises' }) + '\n');
    return;
  }

  // 2. Compras por ad (funnel_events level=ad, event_type=purchase) nessas análises.
  const events = await selectRows('funnel_events', {
    analysis_id: `in.(${analysisIds.join(',')})`,
    level: 'eq.ad',
    event_type: 'eq.purchase',
  }, { columns: 'meta_entity_id,count' });

  const purchasesByAd = new Map();
  for (const ev of Array.isArray(events) ? events : []) {
    if (!ev.meta_entity_id) continue;
    const id = String(ev.meta_entity_id);
    purchasesByAd.set(id, (purchasesByAd.get(id) ?? 0) + (Number(ev.count) || 0));
  }
  const adPurchases = [...purchasesByAd.entries()].map(([meta_ad_id, purchases]) => ({ meta_ad_id, purchases }));
  if (adPurchases.length === 0) {
    process.stdout.write(JSON.stringify({ client_slug: args.client, top: [], reason: 'sem compras' }) + '\n');
    return;
  }

  // 3. Mapa ad → criativo (resource embedding pela FK ads.creative_id → creatives).
  const adIds = adPurchases.map((p) => p.meta_ad_id);
  const ads = await selectRows('ads', { meta_ad_id: `in.(${adIds.join(',')})` }, {
    columns: 'meta_ad_id,creatives(meta_creative_id,headline,raw_spec)',
  });
  const adToCreative = new Map();
  for (const ad of Array.isArray(ads) ? ads : []) {
    const cr = ad.creatives;
    if (!cr?.meta_creative_id) continue;
    adToCreative.set(String(ad.meta_ad_id), {
      meta_creative_id: String(cr.meta_creative_id),
      angle: cr.raw_spec?.angle ?? null,
      headline: cr.headline ?? null,
    });
  }

  const top = rankCreativesByPurchases(adPurchases, adToCreative, { topN });
  process.stdout.write(JSON.stringify({ client_slug: args.client, lookback, top }) + '\n');
}

main().catch((err) => {
  process.stderr.write(`[select-top-creatives] ${err.message}\n`);
  process.exit(1);
});
