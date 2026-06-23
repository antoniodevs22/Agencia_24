// Worker de tracking server-side (Cloudflare). Endpoint único POST /e.
// Ordem (Regra de Segurança): origem (CORS por sufixo) → rate limit por IP → validação/sanitização
// NO-PII → persistência (D1 + espelho Supabase) → fan-out best-effort. ADR-0021 / SPEC tracking.

import type { Env, ExecutionContext } from './types';
import { corsHeaders, isAllowedOrigin } from './cors';
import { buildLpEvent } from './event';
import { intEnv, isWithinLimit, windowKey } from './ratelimit';
import { mirrorToSupabase, writeD1 } from './sinks';
import { fanout } from './fanout';

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}

/** Rate limit por IP (janela fixa em KV). Fail-open sem KV. Retorna true se a request pode seguir. */
async function allowRequest(env: Env, ip: string): Promise<boolean> {
  const kv = env.RATE_KV;
  if (!kv) return true; // fail-open: o KV é defesa em profundidade, não a única
  const max = intEnv(env.RATE_LIMIT_MAX, 60);
  const windowSec = intEnv(env.RATE_LIMIT_WINDOW_SEC, 60);
  const key = windowKey(ip, Date.now(), windowSec);
  try {
    const current = Number((await kv.get(key)) ?? '0') || 0;
    const next = current + 1;
    if (!isWithinLimit(next, max)) return false;
    await kv.put(key, String(next), { expirationTtl: windowSec });
    return true;
  } catch {
    return true; // fail-open em indisponibilidade do KV
  }
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const suffix = env.ALLOWED_ORIGIN_SUFFIX ?? '';
    const origin = request.headers.get('Origin');
    const cors = corsHeaders(origin, suffix);
    const url = new URL(request.url);

    // Preflight.
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    // Só POST /e.
    if (url.pathname !== '/e') return json({ error: 'not_found' }, 404, cors);
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, cors);

    // 1) Origem (autorização da superfície pública): exige Origin permitido por sufixo.
    if (!isAllowedOrigin(origin, suffix)) {
      return json({ error: 'forbidden_origin' }, 403, cors);
    }

    // 2) Rate limit por IP.
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!(await allowRequest(env, ip))) {
      return json({ error: 'rate_limited' }, 429, cors);
    }

    // 3) Validação + sanitização NO-PII.
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return json({ error: 'invalid_json' }, 400, cors);
    }
    const country = request.headers.get('CF-IPCountry');
    const built = buildLpEvent(raw, { country, fallbackEventId: crypto.randomUUID() });
    if (!built.ok) return json({ error: built.error }, 400, cors);

    // 4) Persistência: D1 síncrono (fonte ao edge); espelho Supabase + fan-out best-effort.
    try {
      await writeD1(env, built.row);
    } catch (err) {
      // D1 é a gravação primária; se falhar, é erro do servidor (cliente pode reenviar — idempotente).
      return json({ error: 'persist_failed', detail: String(err).slice(0, 120) }, 500, cors);
    }

    ctx.waitUntil(
      mirrorToSupabase(env, built.row).catch((err) =>
        console.warn('mirror lp_events falhou (best-effort):', String(err).slice(0, 200)),
      ),
    );
    ctx.waitUntil(fanout(env, built.row).catch(() => undefined));

    return json({ ok: true, event_id: built.row.event_id }, 202, cors);
  },
};
