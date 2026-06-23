import { Hono } from 'hono';
import { handle } from 'hono/vercel';
import { setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import {
  SESSION_COOKIE,
  createSessionToken,
  sessionCookieOptions,
  verifyPassword,
} from '@/lib/auth';
import { checkLoginRateLimit } from '@/lib/ratelimit';
import { getEnv } from '@/lib/env';

// API do dashboard via Hono (ADR-0005). Auth + endpoints JSON. Roda em Node (jose/Web Crypto ok).
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const app = new Hono().basePath('/api');

const loginSchema = z.object({
  password: z.string().min(1).max(200),
  turnstileToken: z.string().max(4096).optional(),
});

function clientIp(forwarded: string | undefined): string {
  return forwarded?.split(',')[0]?.trim() || 'unknown';
}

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

export const GET = handle(app);
export const POST = handle(app);
