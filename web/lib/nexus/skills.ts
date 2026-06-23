// Allowlist server-side intent → skill (Regra de Segurança §validação). Este é o ÚNICO ponto onde
// uma intenção do usuário (vinda da fala, que é DADO hostil) vira um nome de skill. Texto livre
// NUNCA vira nome de skill: o slug é fixo por intenção, e os args passam por charset restrito.
// PURO e sem I/O → testável isoladamente; importável fora de RSC (sem 'server-only').

import type { JobKind } from '../services/types';

export interface NexusAction {
  /** Slug da skill on-disk (fixo; resolvido por allowlist, nunca por texto livre). */
  slug: string;
  /** Tipo do job na fila (enum agent_job_kind). */
  kind: JobKind;
  /** Rótulo humano para a confirmação em dois turnos. */
  label: string;
  /** Se a ação aceita um product_slug opcional nos args. */
  acceptsProduct: boolean;
  /** Se a ação aceita um meta_campaign_id nos args (alvo da ação, ex.: ativação). */
  acceptsCampaign?: boolean;
}

/**
 * Ações de ESCRITA que o Nexus pode PROPOR (todas só enfileiram agent_jobs).
 * Restrito ao cliente-exemplo (placeholders do template). Ampliar por cliente quando operar.
 */
export const NEXUS_ACTIONS: Record<string, NexusAction> = {
  create_traffic: {
    slug: 'create-traffic-cliente-exemplo-campaign',
    kind: 'create',
    label: 'Criar campanha de tráfego (PAUSED)',
    acceptsProduct: true,
  },
  analyze: {
    slug: 'funnel-analytics-cliente-exemplo-campaign',
    kind: 'analyze',
    label: 'Analisar funil das campanhas',
    acceptsProduct: false,
  },
  summarize: {
    slug: 'daily-summary-cliente-exemplo',
    kind: 'summarize',
    label: 'Gerar resumo diário',
    acceptsProduct: false,
  },
  create_sales: {
    slug: 'create-sales-cliente-exemplo-campaign',
    kind: 'create_sales',
    label: 'Criar campanha de vendas (PAUSED, reusa vencedores)',
    acceptsProduct: true,
  },
  activate: {
    slug: 'activate-campaign-cliente-exemplo',
    kind: 'activate',
    label: 'Ativar campanha (liga gasto real — exige confirmação)',
    acceptsProduct: false,
    acceptsCampaign: true,
  },
  create_landing: {
    slug: 'create-landing-page-cliente-exemplo',
    kind: 'landing',
    label: 'Criar rascunho de landing page',
    acceptsProduct: true,
  },
  publish_landing: {
    slug: 'publish-landing-page-cliente-exemplo',
    kind: 'landing_publish',
    label: 'Publicar landing page',
    acceptsProduct: false,
  },
};

/** Clientes que o Nexus pode operar (allowlist; nunca aceitar slug arbitrário do cliente). */
export const ALLOWED_CLIENT_SLUGS = ['cliente-exemplo'];

const SLUG_RE = /^[a-z0-9-]{1,64}$/;
/** IDs externos da Meta são numéricos (text no banco). Charset restrito (nunca texto livre). */
const META_ID_RE = /^[0-9]{1,32}$/;

export interface ResolvedAction {
  action: NexusAction;
  clientSlug: string;
  productSlug: string | null;
  campaignId: string | null;
  args: Record<string, string>;
}

export type ResolveResult = { ok: true; resolved: ResolvedAction } | { ok: false; error: string };

/**
 * Resolve uma proposta de ação do Nexus em algo executável e seguro. Valida:
 *  - intenção pertence à allowlist (→ slug fixo);
 *  - client_slug pertence à allowlist de clientes;
 *  - product_slug (se houver) casa o charset restrito.
 * Qualquer falha aborta (na dúvida, recusa).
 */
export function resolveNexusAction(
  intent: string,
  clientSlug: string,
  productSlug?: string | null,
  campaignId?: string | null,
): ResolveResult {
  const action = NEXUS_ACTIONS[intent];
  if (!action) return { ok: false, error: `intenção não permitida: ${intent}` };

  if (!ALLOWED_CLIENT_SLUGS.includes(clientSlug)) {
    return { ok: false, error: `cliente não permitido: ${clientSlug}` };
  }

  const args: Record<string, string> = { client_slug: clientSlug };
  let product: string | null = null;
  if (productSlug) {
    if (!action.acceptsProduct) {
      return { ok: false, error: `ação ${intent} não aceita product_slug` };
    }
    if (!SLUG_RE.test(productSlug)) {
      return { ok: false, error: `product_slug inválido (charset): ${productSlug}` };
    }
    product = productSlug;
    args.product_slug = productSlug;
  }

  let campaign: string | null = null;
  if (campaignId) {
    if (!action.acceptsCampaign) {
      return { ok: false, error: `ação ${intent} não aceita meta_campaign_id` };
    }
    if (!META_ID_RE.test(campaignId)) {
      return { ok: false, error: `meta_campaign_id inválido (charset): ${campaignId}` };
    }
    campaign = campaignId;
    args.meta_campaign_id = campaignId;
  } else if (action.acceptsCampaign) {
    // Ações com alvo (ex.: ativação) EXIGEM o alvo: na dúvida, recusa (SPEC §11).
    return { ok: false, error: `ação ${intent} exige meta_campaign_id` };
  }

  return {
    ok: true,
    resolved: { action, clientSlug, productSlug: product, campaignId: campaign, args },
  };
}
