// Headers de segurança + CSP por nonce (ADR-0006 / SPEC §11). Sem `server-only`: o middleware
// roda em edge e importa daqui. Não acessa segredos — só monta strings de header.

/** Gera um nonce aleatório (base64) para a CSP. */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

/**
 * Content-Security-Policy por nonce. `script-src` exige o nonce (sem inline solto). `connect-src`
 * permite só same-origin (o browser não fala com o Supabase direto — ADR-0005). Em dev,
 * 'unsafe-eval' é liberado para o HMR do Next.
 */
export function contentSecurityPolicy(nonce: string, isDev: boolean): string {
  const scriptSrc = isDev
    ? `'self' 'nonce-${nonce}' 'unsafe-eval'`
    : `'self' 'nonce-${nonce}'`;
  return [
    `default-src 'self'`,
    `script-src ${scriptSrc}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `font-src 'self'`,
    `connect-src 'self'`,
    `frame-ancestors 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `object-src 'none'`,
  ].join('; ');
}

/** Headers de segurança aplicados a TODA resposta (menos a CSP, que depende do nonce). */
export function baseSecurityHeaders(): Record<string, string> {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
  };
}
