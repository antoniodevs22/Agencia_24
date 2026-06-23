import 'server-only';
import { SignJWT, jwtVerify } from 'jose';
import { getEnv } from '../env';

// Confirmação em DOIS TURNOS (SPEC §8 Onda 7). A ação de escrita proposta pelo Nexus vira um TOKEN
// ASSINADO (HS256, AUTH_SECRET), nunca um `confirm=true` livre: o modelo NÃO consegue forjá-lo, e o
// enfileiramento só acontece quando o operador HUMANO devolve o token via /api/nexus/confirm.
// Stateless de propósito (sobrevive a serverless): a allowlist é re-validada na confirmação.

const CONFIRM_TTL_SECONDS = 5 * 60; // janela curta para confirmar

function secretKey(): Uint8Array {
  return new TextEncoder().encode(getEnv().AUTH_SECRET);
}

export interface ConfirmationClaims {
  /** Intenção da allowlist (resolvida em slug no servidor). */
  intent: string;
  client_slug: string;
  product_slug: string | null;
  /** Alvo da ação quando aplicável (ex.: ativação). IDs da Meta são numéricos. */
  meta_campaign_id: string | null;
}

/** Assina um token de confirmação de ação (curto). `purpose` evita confusão com o cookie de sessão. */
export async function createConfirmationToken(claims: ConfirmationClaims): Promise<string> {
  return new SignJWT({ purpose: 'nexus-confirm', ...claims })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${CONFIRM_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Verifica o token e devolve os claims, ou null se inválido/expirado/propósito errado. */
export async function verifyConfirmationToken(
  token: string | undefined,
): Promise<ConfirmationClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] });
    if (payload['purpose'] !== 'nexus-confirm') return null;
    const intent = payload['intent'];
    const clientSlug = payload['client_slug'];
    const productSlug = payload['product_slug'];
    const metaCampaignId = payload['meta_campaign_id'];
    if (typeof intent !== 'string' || typeof clientSlug !== 'string') return null;
    return {
      intent,
      client_slug: clientSlug,
      product_slug: typeof productSlug === 'string' ? productSlug : null,
      meta_campaign_id: typeof metaCampaignId === 'string' ? metaCampaignId : null,
    };
  } catch {
    return null;
  }
}
