import { Hono } from 'hono';
import type { Context } from 'hono';
import { handle } from 'hono/vercel';
import { setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
  verifyPassword,
} from '@/lib/auth';
import { checkLoginRateLimit, checkApiRateLimit } from '@/lib/ratelimit';
import { logger, resolveRequestId } from '@/lib/observability/logger';
import { getEnv } from '@/lib/env';
import { runChat } from '@/lib/nexus/chat';
import { sanitizeHistory } from '@/lib/nexus/memory';
import { verifyConfirmationToken } from '@/lib/nexus/confirm';
import { resolveNexusAction } from '@/lib/nexus/skills';
import { transcribe, SttNotConfiguredError } from '@/lib/nexus/stt';
import { synthesize, TtsNotConfiguredError } from '@/lib/nexus/tts';
import { getClientBySlug } from '@/lib/services/clients';
import { enqueueJob, listRecentJobs } from '@/lib/services/jobs';
import {
  editSchema,
  publishSchema,
  applySectionEdit,
  enqueuePublish,
} from '@/lib/api/landing-pages';
import { startWatch, listNarrations } from '@/lib/nexus/autonomous-mode';

// API do dashboard via Hono (ADR-0005). Auth + endpoints JSON. Roda em Node (jose/Web Crypto ok).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const app = new Hono<{ Variables: { requestId: string } }>().basePath('/api');

function clientIp(forwarded: string | undefined): string {
  return forwarded?.split(',')[0]?.trim() || 'unknown';
}

// ── Observabilidade (Onda 11, ADR-0022) ──────────────────────────────────────
// Correlation id por request: reusa x-request-id seguro de entrada ou gera um; devolve em X-Request-Id.
app.use('*', async (c, next) => {
  const requestId = resolveRequestId(c.req.header('x-request-id'));
  c.set('requestId', requestId);
  c.header('X-Request-Id', requestId);
  await next();
});

// Erro global: loga server-side (sem PII/stack) e responde sanitizado com o request_id (ADR-0022).
app.onError((err, c) => {
  const requestId = c.get('requestId') ?? 'unknown';
  logger.error('unhandled_api_error', {
    request_id: requestId,
    path: c.req.path,
    method: c.req.method,
    err: String(err).slice(0, 200),
  });
  return c.json({ error: 'internal_error', request_id: requestId }, 500);
});

app.notFound((c) => c.json({ error: 'not_found' }, 404));

type AppContext = Context<{ Variables: { requestId: string } }>;

/** Helper de rate limit por bucket: responde 429 se estourar; null se pode prosseguir. */
async function rateLimited(c: AppContext, bucket: string, limit?: number) {
  const ip = clientIp(c.req.header('x-forwarded-for'));
  if (await checkApiRateLimit(ip, bucket, limit)) return null;
  logger.warn('rate_limited', { request_id: c.get('requestId'), bucket });
  return c.json({ error: 'rate_limited' }, 429);
}

// Liveness simples (sem segredo/PII) — alvo de cron/monitor (vercel.json).
app.get('/health', (c) => c.json({ ok: true, ts: new Date().toISOString() }));

const loginSchema = z.object({
  password: z.string().min(1).max(200),
  turnstileToken: z.string().max(4096).optional(),
});

async function verifyTurnstile(
  secret: string,
  token: string | undefined,
  ip: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch {
    return false;
  }
}

// Ordem (Regra de Segurança): rate limit → (Turnstile) → validação Zod → senha → cookie.
app.post('/auth/login', async (c) => {
  const ip = clientIp(c.req.header('x-forwarded-for'));

  if (!(await checkLoginRateLimit(ip))) {
    return c.json({ error: 'rate_limited' }, 429);
  }

  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'invalid_request' }, 400);
  }

  const turnstileSecret = getEnv().CLOUDFLARE_TURNSTILE_SECRET_KEY;
  if (turnstileSecret) {
    const ok = await verifyTurnstile(turnstileSecret, parsed.data.turnstileToken, ip);
    if (!ok) return c.json({ error: 'invalid_credentials' }, 401);
  }

  if (!(await verifyPassword(parsed.data.password))) {
    // Mensagem genérica: não revela qual etapa falhou.
    return c.json({ error: 'invalid_credentials' }, 401);
  }

  const token = await createSessionToken();
  setCookie(c, SESSION_COOKIE, token, sessionCookieOptions());
  return c.json({ ok: true });
});

app.post('/auth/logout', (c) => {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

// Protegido pelo middleware (exige sessão).
app.get('/me', (c) => c.json({ authed: true }));

// ── Nexus (Onda 7) — todas protegidas pelo middleware (exigem sessão) ─────────
const nexusChatSchema = z.object({
  message: z.string().min(1).max(2000),
  history: z.array(z.unknown()).max(40).optional(),
});

// Fala/histórico são DADO hostil → validados aqui antes de virar prompt (anti prompt-injection).
app.post('/nexus/chat', async (c) => {
  const rl = await rateLimited(c, 'nexus', 20);
  if (rl) return rl;
  const body = await c.req.json().catch(() => null);
  const parsed = nexusChatSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
  try {
    const history = sanitizeHistory(parsed.data.history ?? []);
    const result = await runChat(history, parsed.data.message);
    return c.json(result);
  } catch (err) {
    return c.json({ error: 'nexus_error', detail: String(err).slice(0, 160) }, 502);
  }
});

const nexusConfirmSchema = z.object({ token: z.string().min(1).max(4096) });

// Confirmação em dois turnos: só aqui (com token assinado) uma proposta vira job em agent_jobs.
app.post('/nexus/confirm', async (c) => {
  const rl = await rateLimited(c, 'nexus', 20);
  if (rl) return rl;
  const body = await c.req.json().catch(() => null);
  const parsed = nexusConfirmSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);

  const claims = await verifyConfirmationToken(parsed.data.token);
  if (!claims) return c.json({ error: 'invalid_or_expired' }, 400);

  // Defesa em profundidade: re-valida a allowlist mesmo com token válido.
  const resolved = resolveNexusAction(
    claims.intent,
    claims.client_slug,
    claims.product_slug,
    claims.meta_campaign_id,
  );
  if (!resolved.ok) return c.json({ error: 'forbidden_action', detail: resolved.error }, 403);

  const client = await getClientBySlug(claims.client_slug);
  if (!client) return c.json({ error: 'client_not_found' }, 404);

  try {
    const job = await enqueueJob({
      clientId: client.id,
      skill: resolved.resolved.action.slug,
      kind: resolved.resolved.action.kind,
      args: resolved.resolved.args,
      requestedBy: 'nexus',
    });
    return c.json({ ok: true, job: { id: job.id, skill: job.skill, kind: job.kind } });
  } catch (err) {
    // Índice único parcial barra job ativo duplicado (idempotência da fila).
    return c.json({ error: 'enqueue_failed', detail: String(err).slice(0, 160) }, 409);
  }
});

// STT (opcional): áudio → texto. Sem OPENAI_API_KEY → 501 (UI cai para texto).
app.post('/nexus/stt', async (c) => {
  const rl = await rateLimited(c, 'stt', 20);
  if (rl) return rl;
  const form = await c.req.formData().catch(() => null);
  const audio = form?.get('audio');
  if (!(audio instanceof Blob)) return c.json({ error: 'no_audio' }, 400);
  try {
    return c.json({ text: await transcribe(audio) });
  } catch (err) {
    if (err instanceof SttNotConfiguredError) return c.json({ error: 'stt_unavailable' }, 501);
    return c.json({ error: 'stt_error' }, 502);
  }
});

const nexusTtsSchema = z.object({ text: z.string().min(1).max(2000) });

// TTS (opcional): texto → áudio MPEG. Sem ElevenLabs → 501 (UI mostra só o texto).
app.post('/nexus/tts', async (c) => {
  const rl = await rateLimited(c, 'tts', 30);
  if (rl) return rl;
  const body = await c.req.json().catch(() => null);
  const parsed = nexusTtsSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);
  try {
    const audio = await synthesize(parsed.data.text);
    return c.body(audio, 200, { 'Content-Type': 'audio/mpeg' });
  } catch (err) {
    if (err instanceof TtsNotConfiguredError) return c.json({ error: 'tts_unavailable' }, 501);
    return c.json({ error: 'tts_error' }, 502);
  }
});

// Atividade recente do runner (feed do widget): últimos jobs da fila.
app.get('/nexus/narrations', async (c) => {
  const jobs = await listRecentJobs(10);
  return c.json({
    jobs: jobs.map((j) => ({ id: j.id, skill: j.skill, status: j.status, created_at: j.created_at })),
  });
});

// ── Modo autônomo do Nexus (Onda 9, SPEC-013) — protegidas por sessão ─────────
const startWatchSchema = z.object({
  client_slug: z.string().min(1).max(64),
  target_kind: z.string().min(1).max(40),
  job_id: z.string().uuid().optional(),
  target_id: z.string().uuid().optional(),
  session_id: z.string().min(8).max(64),
});

// Inicia o modo autônomo: cria um autonomous_watch (fase 'watching'). Validação na fronteira.
app.post('/nexus/autonomous/start', async (c) => {
  const rl = await rateLimited(c, 'autonomous', 20);
  if (rl) return rl;
  const body = await c.req.json().catch(() => null);
  const parsed = startWatchSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);

  const result = await startWatch({
    clientSlug: parsed.data.client_slug,
    targetKind: parsed.data.target_kind,
    jobId: parsed.data.job_id ?? null,
    targetId: parsed.data.target_id ?? null,
    sessionId: parsed.data.session_id,
  });
  if (!result.ok) return c.json({ error: result.error }, result.status as 400 | 403 | 404);
  return c.json({
    ok: true,
    watch: { id: result.watch.id, phase: result.watch.phase, target_kind: result.watch.target_kind },
  });
});

// Poll de narrações de uma sessão (o browser fala as novas). Cursor `after` (ISO) exclusivo.
const SESSION_RE = /^[A-Za-z0-9_-]{8,64}$/;
app.get('/nexus/autonomous/narrations', async (c) => {
  const sessionId = c.req.query('session_id') ?? '';
  if (!SESSION_RE.test(sessionId)) return c.json({ error: 'invalid_session' }, 400);
  const after = c.req.query('after');
  const narrations = await listNarrations(sessionId, after);
  return c.json({
    narrations: narrations.map((n) => ({
      id: n.id,
      text: n.text,
      kind: n.kind,
      image_path: n.image_path,
      created_at: n.created_at,
    })),
  });
});

// ── Editor de landing page (Onda 9, SPEC-012) — protegidas por sessão ─────────
// Edição de rascunho síncrona: aplica um edit-path validado por seção a landing_page_sections.
app.post('/landing/edit', async (c) => {
  const rl = await rateLimited(c, 'landing', 60);
  if (rl) return rl;
  const body = await c.req.json().catch(() => null);
  const parsed = editSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);

  const result = await applySectionEdit(parsed.data);
  if (!result.ok) return c.json({ error: result.error }, result.status as 400 | 404 | 409);
  return c.json({ ok: true, section: result.section });
});

// Publicação: job pesado enfileirado (idempotente). O dashboard nunca publica no request.
app.post('/landing/publish', async (c) => {
  const rl = await rateLimited(c, 'landing', 60);
  if (rl) return rl;
  const body = await c.req.json().catch(() => null);
  const parsed = publishSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'invalid_request' }, 400);

  const result = await enqueuePublish(parsed.data.landing_page_id);
  if (!result.ok) return c.json({ error: result.error }, result.status as 404 | 409);
  return c.json({ ok: true, job_id: result.jobId });
});

export const GET = handle(app);
export const POST = handle(app);
