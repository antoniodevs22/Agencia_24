import 'server-only';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

// Rate limit do login (ADR-0006). Sliding window por IP. Se o Upstash não estiver configurado/
// disponível, DEGRADA para permitir (fail-open SÓ no rate limit, nunca na auth) e loga o fato —
// a senha + hash continuam sendo a barreira real.

let limiter: Ratelimit | null = null;
let initTried = false;

function getLimiter(): Ratelimit | null {
  if (initTried) return limiter;
  initTried = true;
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    console.warn('ratelimit: Upstash não configurado — login sem rate limit (fail-open)');
    return null;
  }
  limiter = new Ratelimit({
    redis: new Redis({ url, token }),
    limiter: Ratelimit.slidingWindow(5, '60 s'),
    prefix: 'ratelimit:login',
  });
  return limiter;
}

/** Retorna true se a request pode prosseguir; false se estourou o limite. */
export async function checkLoginRateLimit(ip: string): Promise<boolean> {
  const rl = getLimiter();
  if (!rl) return true; // fail-open
  try {
    const { success } = await rl.limit(ip);
    return success;
  } catch (err) {
    console.warn('ratelimit: Upstash indisponível — fail-open neste request', err);
    return true;
  }
}
