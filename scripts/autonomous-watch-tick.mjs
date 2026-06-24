// autonomous-watch-tick.mjs — UM tick do modo autônomo do Nexus (Onda 9, ADR-0019).
// Headless: REST + SUPABASE_SECRET_KEY (nunca MCP). Lê o watch + o estado OBSERVADO do job real,
// roda a máquina de fases PURA (scripts/lib/watch-phases.mjs), insere ≤1 nexus_narration e avança a
// fase, com cursores idempotentes. Determinístico: não precisa de LLM (a opinião de review é resumo
// de fatos; a versão com visão é ponto de extensão — SPEC-014).
//
// Uso: node --env-file=.env.local scripts/autonomous-watch-tick.mjs --watch-id <uuid>

import { selectRows, updateRows, insertRows, logOperation } from './lib/supabase-rest.mjs';
import { advanceWatch } from './lib/watch-phases.mjs';

function fail(msg, code = 1) {
  console.error(`autonomous-watch-tick: ${msg}`);
  process.exit(code);
}

function argValue(flag) {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const watchId = argValue('--watch-id');
if (!watchId || !UUID_RE.test(watchId)) fail('--watch-id <uuid> obrigatório', 2);

// 1) Lê o watch (estado fresco).
const watchRows = await selectRows('autonomous_watches', { id: `eq.${watchId}` }, { limit: 1 });
const watch = Array.isArray(watchRows) ? watchRows[0] : null;
if (!watch) fail(`watch não encontrado: ${watchId}`, 1);

// Terminal? Nada a fazer (idempotente).
if (watch.phase === 'done' || watch.phase === 'failed') {
  console.log(JSON.stringify({ watch_id: watchId, phase: watch.phase, advanced: false, terminal: true }));
  process.exit(0);
}

// 2) Estado observado do job real (se houver job vinculado).
const observedJobId = watch.agent_job_id ?? watch.publish_job_id ?? null;
let observed = { jobStatus: null, jobError: null, jobResult: null };
if (observedJobId) {
  const jobRows = await selectRows(
    'agent_jobs',
    { id: `eq.${observedJobId}` },
    { columns: 'id,status,error,result', limit: 1 },
  );
  const job = Array.isArray(jobRows) ? jobRows[0] : null;
  if (job) observed = { jobStatus: job.status, jobError: job.error, jobResult: job.result };
}

// 3) Na fase reviewing, monta a opinião (resumo de fatos saneados; visão é extensão).
if (watch.phase === 'reviewing') {
  observed.reviewText = buildReviewText(watch, observed.jobResult);
}

// 4) Transição PURA.
const next = advanceWatch(watch, observed);

// 5) Insere ≤1 narração (só quando o milestone é novo).
let narrationId = null;
if (next.narration) {
  const [n] = await insertRows('nexus_narrations', {
    watch_id: watch.id,
    session_id: watch.session_id ?? null,
    text: next.narration.text,
    kind: next.narration.kind,
  });
  narrationId = n?.id ?? null;
}

// 6) Notificação best-effort na fase notifying (degrada para log; nunca trava).
if (watch.phase === 'notifying') {
  await notifyBestEffort(watch, next.narration?.text ?? 'tarefa concluída');
}

// 7) Avança a fase + cursores (last_event_ts roda o claim; milestone é o cursor de idempotência).
const patch = {
  phase: next.phase,
  last_narrated_milestone: next.milestone,
  last_event_ts: new Date().toISOString(),
};
if (next.terminal) patch.result = { final_phase: next.phase, observed_job: observedJobId };
await updateRows('autonomous_watches', { id: `eq.${watch.id}` }, patch, { returning: false });

await logOperation({
  clientId: watch.client_id ?? null,
  entityType: 'autonomous_watch',
  entityId: watch.id,
  action: 'update',
  actor: 'skill',
  summary: `${watch.phase} → ${next.phase}${narrationId ? ' (+narração)' : ''}`,
  details: { milestone: next.milestone, narration_id: narrationId, terminal: next.terminal },
});

console.log(
  JSON.stringify({
    watch_id: watch.id,
    from_phase: watch.phase,
    to_phase: next.phase,
    milestone: next.milestone,
    narration_id: narrationId,
    terminal: next.terminal,
    advanced: watch.phase !== next.phase,
  }),
);

// ── helpers ──────────────────────────────────────────────────────────────────

/** Resumo curto de fatos SANEADOS do resultado (allowlist de chaves; nunca despeja o objeto). */
function buildReviewText(w, result) {
  const facts = [];
  if (result && typeof result === 'object') {
    for (const [key, label] of [
      ['status', 'status'],
      ['deploy_status', 'deploy'],
      ['sections', 'seções'],
      ['url', 'url'],
      ['subdomain', 'subdomínio'],
    ]) {
      const v = result[key];
      if (['string', 'number', 'boolean'].includes(typeof v)) facts.push(`${label}: ${v}`);
    }
  }
  const tail = facts.length ? facts.join(' · ') : 'resultado consistente';
  return `Revisei ${w.target_kind}. ${tail}.`;
}

/** Notifica por email (Resend) se configurado; senão, log. Best-effort — nunca lança. */
async function notifyBestEffort(w, text) {
  try {
    if (!process.env.RESEND_API_KEY || !process.env.AUTONOMOUS_NOTIFY_EMAIL) {
      console.error(`autonomous-watch-tick: notificação log-only (sem Resend): ${text}`);
      return;
    }
    const { createRequire } = await import('node:module');
    const require = createRequire(import.meta.url);
    const { sendEmail } = require('./send-email.cjs');
    await sendEmail({
      to: process.env.AUTONOMOUS_NOTIFY_EMAIL,
      subject: `Nexus — ${w.target_kind} concluído`,
      text,
    });
  } catch (e) {
    console.error(`autonomous-watch-tick: notificação falhou (best-effort): ${String(e).slice(0, 120)}`);
  }
}
