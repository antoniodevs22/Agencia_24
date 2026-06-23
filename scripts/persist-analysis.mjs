#!/usr/bin/env node
// Persiste no Supabase o resultado de UMA análise read-only de funil (a Meta NÃO é mutada).
// Entrada: JSON (arg de caminho OU stdin) montado pela skill `funnel-analytics-...` após ler a Meta.
// Escreve 1 analyses → N metric_snapshots + N analysis_findings + 7 funnel_events/entidade,
// + operation_logs + manifest. Sem upsert: cada execução é uma análise nova (append-only, SPEC §6).
//
// Uso:
//   node --env-file=.env.local scripts/persist-analysis.mjs spec.json
//   cat spec.json | node --env-file=.env.local scripts/persist-analysis.mjs

import { readFile } from 'node:fs/promises';
import { getClientBySlug, insertRows, logOperation } from './lib/supabase-rest.mjs';
import { writeManifest } from './lib/manifest.mjs';
import { buildFunnelEvents } from './lib/funnel.mjs';
import {
  ANALYSIS_VERDICTS,
  FINDING_SEVERITIES,
  FUNNEL_LEVELS,
  METRIC_LEVELS,
} from './lib/verdict.mjs';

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

/** Valida que um valor pertence a um enum conhecido (fronteira: dado da skill é hostil). */
function oneOf(value, allowed, ctx, fallback) {
  if (value === undefined || value === null) return fallback;
  if (!allowed.includes(value)) {
    throw new Error(`Valor inválido em ${ctx}: "${value}" (esperado um de ${allowed.join('|')}).`);
  }
  return value;
}

async function main() {
  const spec = await readInput();

  const clientSlug = required(spec, 'client_slug', 'spec');
  const snapshots = Array.isArray(spec.snapshots) ? spec.snapshots : [];
  const findings = Array.isArray(spec.findings) ? spec.findings : [];
  const funnels = Array.isArray(spec.funnels) ? spec.funnels : [];

  if (funnels.length === 0) {
    throw new Error('Análise sem funil: forneça ao menos 1 entidade em `funnels`.');
  }

  const client = await getClientBySlug(clientSlug);

  // ── 1. analyses (cabeçalho da análise) ──────────────────────────────────────
  const [analysis] = await insertRows('analyses', {
    client_id: client.id,
    objective: spec.objective ?? null,
    window_start: spec.window_start ?? null,
    window_stop: spec.window_stop ?? null,
    compare_window: spec.compare_window ?? null,
    entities_analyzed: spec.entities_analyzed ?? null,
    overall_verdict: oneOf(spec.overall_verdict, ANALYSIS_VERDICTS, 'overall_verdict', 'no_data'),
    summary: spec.summary ?? null,
    triggered_by: spec.triggered_by ?? 'cron',
  });

  // ── 2. metric_snapshots ─────────────────────────────────────────────────────
  if (snapshots.length > 0) {
    await insertRows(
      'metric_snapshots',
      snapshots.map((s) => ({
        analysis_id: analysis.id,
        level: oneOf(s.level, METRIC_LEVELS, 'snapshot.level', 'campaign'),
        meta_entity_id: s.meta_entity_id != null ? String(s.meta_entity_id) : null,
        impressions: s.impressions ?? null,
        spend_cents: s.spend_cents ?? null,
        ctr: s.ctr ?? null,
        cpc_cents: s.cpc_cents ?? null,
        cpm_cents: s.cpm_cents ?? null,
        landing_page_views: s.landing_page_views ?? null,
        cplpv_cents: s.cplpv_cents ?? null,
        results: s.results ?? null,
        cost_per_result_cents: s.cost_per_result_cents ?? null,
        rankings: s.rankings ?? null,
        raw: s.raw ?? s,
      })),
      { returning: false },
    );
  }

  // ── 3. analysis_findings (diagnóstico cruza ≥2 métricas — validado pela skill) ─
  if (findings.length > 0) {
    await insertRows(
      'analysis_findings',
      findings.map((f) => ({
        analysis_id: analysis.id,
        severity: oneOf(f.severity, FINDING_SEVERITIES, 'finding.severity', 'info'),
        diagnosis: f.diagnosis ?? null,
        evidence: f.evidence ?? null,
        recommended_action: f.recommended_action ?? null,
        recommendation_type: f.recommendation_type ?? null,
        confidence: f.confidence ?? null,
        is_significant: f.is_significant ?? false,
      })),
      { returning: false },
    );
  }

  // ── 4. funnel_events: SEMPRE 7 etapas por entidade (critério de aceite) ──────
  let funnelRows = [];
  for (const f of funnels) {
    const level = oneOf(f.level, FUNNEL_LEVELS, 'funnel.level', 'campaign');
    funnelRows = funnelRows.concat(
      buildFunnelEvents({
        level,
        metaEntityId: f.meta_entity_id != null ? String(f.meta_entity_id) : null,
        counts: f.counts ?? {},
        spendCents: f.spend_cents ?? null,
        valueCents: f.value_cents ?? null,
      }),
    );
  }
  await insertRows(
    'funnel_events',
    funnelRows.map((r) => ({ analysis_id: analysis.id, ...r })),
    { returning: false },
  );

  // ── 5. Auditoria + manifest ─────────────────────────────────────────────────
  await logOperation({
    clientId: client.id,
    entityType: 'analysis',
    entityId: analysis.id,
    action: 'create',
    actor: 'skill:funnel-analytics',
    summary: `Análise ${analysis.overall_verdict}: ${snapshots.length} snapshots, ${findings.length} findings, ${funnels.length} funis`,
    details: { client_slug: clientSlug, objective: spec.objective ?? null },
  });

  const result = {
    client_id: client.id,
    analysis_id: analysis.id,
    overall_verdict: analysis.overall_verdict,
    snapshot_count: snapshots.length,
    finding_count: findings.length,
    funnel_entity_count: funnels.length,
    funnel_event_count: funnelRows.length,
  };
  const manifestPath = await writeManifest('analysis', { spec, result });
  process.stdout.write(JSON.stringify({ ...result, manifest: manifestPath }) + '\n');
}

main().catch((err) => {
  process.stderr.write(`[persist-analysis] ${err.message}\n`);
  process.exit(1);
});
