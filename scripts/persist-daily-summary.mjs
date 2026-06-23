#!/usr/bin/env node
// Upsert do resumo diário do cliente em daily_summaries (1 linha por (client_id, summary_date)).
// Lê as análises do dia (read-only), agrega em `structured` determinístico e grava + manifest.
// Notificação Telegram é OPCIONAL com fallback log-only (SPEC §8 Onda 4): nunca derruba a skill.
//
// Uso:
//   echo '{"client_slug":"cliente-exemplo","summary":"..."}' \
//     | node --env-file=.env.local scripts/persist-daily-summary.mjs

import { readFile } from 'node:fs/promises';
import { getClientBySlug, selectRows, upsertRows, logOperation } from './lib/supabase-rest.mjs';
import { optionalEnv } from './lib/env.mjs';
import { writeManifest } from './lib/manifest.mjs';
import { aggregateAnalyses, utcDateString } from './lib/daily-summary.mjs';

async function readInput() {
  const fileArg = process.argv[2];
  if (fileArg) return JSON.parse(await readFile(fileArg, 'utf8'));
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

/** Notificação best-effort no Telegram; qualquer falha vira log (nunca lança). */
async function notifyTelegram(text) {
  const token = optionalEnv('TELEGRAM_BOT_TOKEN');
  const chatId = optionalEnv('TELEGRAM_CHAT_ID');
  if (!token || !chatId) {
    process.stderr.write('[daily-summary] Telegram não configurado — log-only.\n');
    return { sent: false, reason: 'not_configured' };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    if (!res.ok) {
      process.stderr.write(`[daily-summary] Telegram falhou (${res.status}) — log-only.\n`);
      return { sent: false, reason: `http_${res.status}` };
    }
    return { sent: true };
  } catch (err) {
    process.stderr.write(`[daily-summary] Telegram erro (${err.message}) — log-only.\n`);
    return { sent: false, reason: 'exception' };
  }
}

async function main() {
  const spec = await readInput();
  const clientSlug = spec.client_slug ?? 'cliente-exemplo';
  const summaryDate = spec.summary_date ?? utcDateString();

  const client = await getClientBySlug(clientSlug);

  // Análises criadas NO dia (janela [date, date+1) em UTC) — base do agregado.
  const analyses = await selectRows(
    'analyses',
    {
      client_id: `eq.${client.id}`,
      and: `(created_at.gte.${summaryDate}T00:00:00Z,created_at.lt.${summaryDate}T23:59:59.999Z)`,
    },
    { columns: 'id,objective,overall_verdict,summary,created_at' },
  );

  const structured = spec.structured ?? aggregateAnalyses(analyses, summaryDate);
  const summaryText =
    spec.summary ??
    `Resumo ${summaryDate}: ${structured.analyses_count} análises, ` +
      `${structured.needs_attention} pedindo atenção.`;

  const [row] = await upsertRows(
    'daily_summaries',
    {
      client_id: client.id,
      summary_date: summaryDate,
      summary: summaryText,
      structured,
    },
    'client_id,summary_date',
  );

  const notify = await notifyTelegram(`📊 ${client.slug} — ${summaryText}`);

  await logOperation({
    clientId: client.id,
    entityType: 'daily_summary',
    entityId: row.id,
    action: 'update',
    actor: 'skill:daily-summary',
    summary: `Resumo diário ${summaryDate} (${structured.analyses_count} análises; telegram=${notify.sent})`,
    details: { client_slug: clientSlug, telegram: notify },
  });

  const result = {
    client_id: client.id,
    daily_summary_id: row.id,
    summary_date: summaryDate,
    analyses_count: structured.analyses_count,
    telegram_sent: notify.sent,
  };
  const manifestPath = await writeManifest('daily-summary', { spec, structured, result });
  process.stdout.write(JSON.stringify({ ...result, manifest: manifestPath }) + '\n');
}

main().catch((err) => {
  process.stderr.write(`[persist-daily-summary] ${err.message}\n`);
  process.exit(1);
});
