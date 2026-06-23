#!/usr/bin/env node
// Ativação de campanha (PAUSED → ACTIVE) — a ÚNICA mutação que gera GASTO REAL. Por isso roda em
// duas fases, com o flip na Meta espremido entre elas e abortando por padrão na dúvida (SPEC §11):
//
//   --phase preflight  → lê o banco, revalida TUDO (cliente/PAUSED/teto/não-vazia) e imprime
//                        { ok, reasons, targets }. Sai 0 (GO) ou 2 (NO-GO). NÃO toca a Meta.
//   --phase commit     → DEPOIS que a skill ligou os alvos na Meta (via MCP), reespelha o estado no
//                        banco (status=ACTIVE em campaign/ad_sets/ads) e loga operation_logs action=activate.
//                        Reexecuta o guard antes de gravar (defesa em profundidade).
//
// O script NUNCA chama a Meta (sem token Meta em env; Meta só via MCP, na skill). Ele guarda o banco.
//
// Uso:
//   node --env-file=.env.local scripts/activate-campaign.mjs --phase preflight --client cliente-exemplo --campaign 120000000000001
//   node --env-file=.env.local scripts/activate-campaign.mjs --phase commit   --client cliente-exemplo --campaign 120000000000001

import { selectRows, updateRows, logOperation, getClientBySlug } from './lib/supabase-rest.mjs';
import { evaluateActivation } from './lib/activation.mjs';
import { writeManifest } from './lib/manifest.mjs';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--phase') out.phase = argv[++i];
    else if (a === '--client') out.client = argv[++i];
    else if (a === '--campaign') out.campaign = argv[++i];
  }
  return out;
}

/** Lê do banco a campanha + ad sets + ads do cliente. Fronteira de validação: tudo por slug/id. */
async function loadEntities(clientSlug, metaCampaignId) {
  const client = await getClientBySlug(clientSlug);
  const campaigns = await selectRows(
    'campaigns',
    { meta_campaign_id: `eq.${metaCampaignId}`, client_id: `eq.${client.id}` },
    { limit: 1 },
  );
  const campaign = Array.isArray(campaigns) ? campaigns[0] : undefined;
  if (!campaign) {
    throw new Error(`Campanha ${metaCampaignId} não encontrada para o cliente ${clientSlug}.`);
  }
  const adSets = await selectRows('ad_sets', { campaign_id: `eq.${campaign.id}` });
  const adSetIds = (Array.isArray(adSets) ? adSets : []).map((s) => s.id);
  const ads = adSetIds.length
    ? await selectRows('ads', { ad_set_id: `in.(${adSetIds.join(',')})` })
    : [];
  return { client, campaign, adSets: adSets ?? [], ads: ads ?? [] };
}

function guard(entities, clientSlug, metaCampaignId) {
  return evaluateActivation({
    ...entities,
    expected: { client_slug: clientSlug, meta_campaign_id: metaCampaignId },
  });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const phase = args.phase ?? 'preflight';
  if (!args.client || !args.campaign) {
    throw new Error('Faltam --client <slug> e --campaign <meta_campaign_id>.');
  }
  if (!/^[a-z0-9-]{1,64}$/.test(args.client)) throw new Error(`client slug inválido: ${args.client}`);
  if (!/^[0-9]{1,32}$/.test(args.campaign)) throw new Error(`meta_campaign_id inválido: ${args.campaign}`);

  const entities = await loadEntities(args.client, args.campaign);
  const verdict = guard(entities, args.client, args.campaign);

  if (phase === 'preflight') {
    process.stdout.write(JSON.stringify({ phase, ...verdict }) + '\n');
    process.exit(verdict.ok ? 0 : 2); // 2 = NO-GO: a skill NÃO deve chamar a Meta
  }

  if (phase === 'commit') {
    // Defesa em profundidade: reespelhar ACTIVE só se o guard AINDA aprova.
    if (!verdict.ok) {
      process.stderr.write(
        `[activate-campaign] commit recusado (NO-GO): ${verdict.reasons.join('; ')}\n`,
      );
      process.exit(2);
    }
    const { client, campaign } = entities;
    await updateRows('campaigns', { id: `eq.${campaign.id}` }, { status: 'ACTIVE' }, { returning: false });
    await updateRows('ad_sets', { campaign_id: `eq.${campaign.id}` }, { status: 'ACTIVE' }, { returning: false });
    const adSetIds = entities.adSets.map((s) => s.id);
    if (adSetIds.length) {
      await updateRows('ads', { ad_set_id: `in.(${adSetIds.join(',')})` }, { status: 'ACTIVE' }, { returning: false });
    }
    await logOperation({
      clientId: client.id,
      entityType: 'campaign',
      entityId: campaign.id,
      action: 'activate',
      actor: 'skill:activate-campaign',
      summary: `Campanha "${campaign.name}" ativada (${entities.adSets.length} ad sets, ${entities.ads.length} ads)`,
      details: { meta_campaign_id: String(campaign.meta_campaign_id), client_slug: args.client },
    });
    const result = {
      phase,
      ok: true,
      client_id: client.id,
      campaign_id: campaign.id,
      meta_campaign_id: String(campaign.meta_campaign_id),
      activated: { ad_sets: entities.adSets.length, ads: entities.ads.length },
      status: 'ACTIVE',
    };
    const manifest = await writeManifest('activate', { args, verdict, result });
    process.stdout.write(JSON.stringify({ ...result, manifest }) + '\n');
    return;
  }

  throw new Error(`Fase desconhecida: ${phase} (use preflight|commit).`);
}

main().catch((err) => {
  process.stderr.write(`[activate-campaign] ${err.message}\n`);
  process.exit(1);
});
