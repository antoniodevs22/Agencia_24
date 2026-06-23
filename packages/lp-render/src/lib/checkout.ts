// Builder da URL de checkout: propaga UTMs + afiliado para o gateway externo. Sem PII.
import { appendUtm } from './utm';
import type { UtmParams } from './utm';
import { buildAffiliateLink } from './affiliate';

export interface CheckoutContext {
  utm?: UtmParams;
  affiliateId?: string | null;
}

/**
 * Monta a URL final de checkout a partir da base configurada (landing_pages.checkout_url),
 * propagando UTMs e afiliado. Retorna null se não há checkout configurado.
 */
export function buildCheckoutUrl(
  checkoutUrl: string | null | undefined,
  ctx: CheckoutContext = {},
): string | null {
  if (!checkoutUrl) return null;
  let url = checkoutUrl;
  if (ctx.utm) url = appendUtm(url, ctx.utm);
  url = buildAffiliateLink(url, ctx.affiliateId);
  return url;
}
