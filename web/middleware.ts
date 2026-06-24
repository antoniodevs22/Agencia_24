import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySessionToken } from './lib/auth';
import {
  baseSecurityHeaders,
  contentSecurityPolicy,
  generateNonce,
} from './lib/security';

// Gate de sessão + headers de segurança em TODA resposta (ADR-0006). Ordem: auth → (authz/validação/
// lógica ficam nos handlers). Edge runtime: jose + Web Crypto.
//
// CSP por nonce: setamos o header tanto na REQUEST (o Next lê daqui e injeta o nonce nos próprios
// scripts de bootstrap) quanto na RESPONSE (o browser aplica). Sem isso, script-src sem
// 'unsafe-inline' quebraria a hidratação.

const PUBLIC_PREFIXES = ['/login', '/api/auth/', '/api/health'];

function isPublic(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isDev = process.env.NODE_ENV !== 'production';
  const nonce = generateNonce();
  const csp = contentSecurityPolicy(nonce, isDev);

  const authed = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);

  // Gate: rota não-pública exige sessão.
  if (!isPublic(pathname) && !authed) {
    if (pathname.startsWith('/api/')) {
      return withHeaders(NextResponse.json({ error: 'unauthorized' }, { status: 401 }), csp);
    }
    return withHeaders(NextResponse.redirect(new URL('/login', req.url)), csp);
  }

  // Já logado tentando ver /login → manda pra overview.
  if (pathname === '/login' && authed) {
    return withHeaders(NextResponse.redirect(new URL('/', req.url)), csp);
  }

  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  return withHeaders(res, csp);
}

function withHeaders(res: NextResponse, csp: string): NextResponse {
  for (const [k, v] of Object.entries(baseSecurityHeaders())) res.headers.set(k, v);
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

export const config = {
  // Tudo, menos assets estáticos do Next.
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
