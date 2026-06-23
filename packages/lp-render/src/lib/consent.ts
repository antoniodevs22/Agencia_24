// Consentimento de cookies (LGPD/GDPR). Chave com prefixo neutro `lp_` (gotcha de tracking: nada
// que identifique a campanha/cliente no client). Sem PII.

export const CONSENT_COOKIE = 'lp_consent';

export type ConsentValue = 'granted' | 'denied' | 'unset';

/** Lê o consentimento de um document.cookie (ou string equivalente). */
export function readConsent(cookieString: string): ConsentValue {
  const match = cookieString.match(new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE}=([^;]+)`));
  const value = match?.[1];
  return value === 'granted' || value === 'denied' ? value : 'unset';
}

/** Serializa o cookie de consentimento (1 ano, SameSite=Lax). */
export function writeConsent(value: Exclude<ConsentValue, 'unset'>): string {
  const maxAge = 60 * 60 * 24 * 365;
  return `${CONSENT_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; SameSite=Lax`;
}

export function hasConsent(cookieString: string): boolean {
  return readConsent(cookieString) === 'granted';
}
