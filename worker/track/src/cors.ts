// CORS por SUFIXO de domínio (Regra de Segurança §superfícies públicas): só origens https cujo
// hostname termina no sufixo configurado (ex.: ".example.com") são aceitas. PURO — testável.

/** True se a origem é https e seu hostname casa o sufixo (ex.: ".example.com" cobre example.com e *.example.com). */
export function isAllowedOrigin(origin: string | null, suffix: string): boolean {
  if (!origin || !suffix) return false;
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  const host = url.hostname.toLowerCase();
  const dotted = suffix.startsWith('.') ? suffix.toLowerCase() : `.${suffix.toLowerCase()}`;
  const apex = dotted.slice(1); // sem o ponto inicial
  return host === apex || host.endsWith(dotted);
}

/**
 * Headers CORS. Quando a origem é permitida, reflete-a (nunca `*` — credenciais/menor superfície).
 * `Vary: Origin` evita cache cross-origin indevido.
 */
export function corsHeaders(origin: string | null, suffix: string): Record<string, string> {
  const base: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && isAllowedOrigin(origin, suffix)) {
    base['Access-Control-Allow-Origin'] = origin;
  }
  return base;
}
