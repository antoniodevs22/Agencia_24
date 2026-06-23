import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { getEnv } from './env';

// Auth do dashboard (ADR-0006). Edge-compatible: usa Web Crypto (crypto.subtle) e jose — sem
// node:crypto — para rodar tanto no middleware (edge) quanto nos route handlers (node).

export const SESSION_COOKIE = 'session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 dias

function secretKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().AUTH_SECRET);
}

/** SHA-256 em hex via Web Crypto (disponível em edge e node 22). */
export async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Comparação em tempo constante de duas strings hex (mesmo length esperado). */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Confere a senha em texto contra o HASH guardado em DASHBOARD_PASSWORD (tempo constante). */
export async function verifyPassword(plain: string): Promise<boolean> {
  const expected = getEnv().DASHBOARD_PASSWORD.trim().toLowerCase();
  const actual = (await sha256Hex(plain)).toLowerCase();
  return timingSafeEqual(actual, expected);
}

/** Assina o JWT de sessão (HS256, exp 7d). */
export async function createSessionToken(): Promise<string> {
  return new SignJWT({ role: 'operator' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Verifica a assinatura/validade do token de sessão. true se válido. */
export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });
    return true;
  } catch {
    return false;
  }
}

/** Opções do cookie de sessão (httpOnly + Secure + SameSite=Lax) — formato aceito pelo Hono. */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax' as const,
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}
