// Captura e propagação de UTMs (sem PII). Usado pelo template e pelo builder de checkout.

export const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
] as const;

export type UtmParams = Partial<Record<(typeof UTM_KEYS)[number], string>>;

/** Extrai os UTMs de uma query string (?a=b&...). Ignora chaves fora da allowlist. */
export function parseUtmParams(search: string): UtmParams {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const out: UtmParams = {};
  for (const key of UTM_KEYS) {
    const v = params.get(key);
    if (v) out[key] = v;
  }
  return out;
}

/** Anexa UTMs a uma URL (não sobrescreve os já presentes). */
export function appendUtm(url: string, utm: UtmParams): string {
  const u = new URL(url);
  for (const key of UTM_KEYS) {
    const v = utm[key];
    if (v && !u.searchParams.has(key)) u.searchParams.set(key, v);
  }
  return u.toString();
}
