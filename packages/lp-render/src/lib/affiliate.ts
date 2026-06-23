// Link de afiliado: anexa o parâmetro de afiliado de forma idempotente.

export const AFFILIATE_PARAM = 'aff';

/** Anexa o id de afiliado à URL (não sobrescreve um já presente). */
export function buildAffiliateLink(url: string, affiliateId: string | null | undefined): string {
  if (!affiliateId) return url;
  const u = new URL(url);
  if (!u.searchParams.has(AFFILIATE_PARAM)) u.searchParams.set(AFFILIATE_PARAM, affiliateId);
  return u.toString();
}
