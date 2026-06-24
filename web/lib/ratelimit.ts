import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

// Rate limit do login (ADR-0006). Sliding window por IP. Se o Upstash não estiver configurado/
// disponível, DEGRADA para permitir (fail-open SÓ no rate limit, nunca na auth) e loga o fato —
// a senha + hash continuam sendo a barreira real.

let redis: Redis | null = null;
let redisTried = false;
const limiters = new Map<string, Ratelimit>();

function getRedis(): Redis | null {
  if (redisTried) return redis;
  redisTried = true;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    console.warn('ratelimit: Upstash não configurado — fail-open (rate limit best-effort)');
    return null;
  }
  redis = new Redis({ url, token });
  return redis;
}

/** Cria/cacheia um limiter por bucket (sliding window). */
function getLimiter(bucket: string, limit: number, window: `${number} s`): Ratelimit | null {
  const r = getRedis();
  if (!r) return null;
  const key = `${bucket}:${limit}:${window}`;
  let rl = limiters.get(key);
  if (!rl) {
    rl = new Ratelimit({ redis: r, limiter: Ratelimit.slidingWindow(limit, window), prefix: `ratelimit:${bucket}` });
    limiters.set(key, rl);
  }
  return rl;
}

/**
 * Núcleo do rate limit por IP+bucket. Retorna true se pode prosseguir; **fail-open** (true) quando o
 * Upstash está ausente/indisponível — o fail-open vale SÓ aqui, nunca na auth/validação (ADR-0022).
 */
export async function checkRateLimit(
  bucket: string,
  ip: string,
  limit: number,
  window: `${number} s`,
): Promise<boolean> {
  const rl = getLimiter(bucket, limit, window);
  if (!rl) return true; // fail-open
  try {
    const { success } = await rl.limit(ip);
    return success;
  } catch (err) {
    console.warn(`ratelimit[${bucket}]: Upstash indisponível — fail-open neste request`, err);
    return true;
  }
}

/** Rate limit do login: 5 tentativas / 60s por IP (ADR-0006). */
export function checkLoginRateLimit(ip: string): Promise<boolean> {
  return checkRateLimit('login', ip, 5, '60 s');
}

/**
 * Rate limit das rotas de mutação/custo (Nexus/editor/autônomo). Default 30/60s por IP — generoso
 * para uso humano, barra abuso volumétrico. `bucket` separa os limites por tipo de rota.
 */
export function checkApiRateLimit(ip: string, bucket: string, limit = 30): Promise<boolean> {
  return checkRateLimit(`api:${bucket}`, ip, limit, '60 s');
}
