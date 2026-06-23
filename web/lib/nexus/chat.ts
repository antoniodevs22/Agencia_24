import 'server-only';
import { callMessages } from './anthropic';
import { NEXUS_SYSTEM_PROMPT } from './prompt';
import { NEXUS_TOOLS, READ_TOOL_NAMES, executeReadTool } from './tools';
import { resolveNexusAction } from './skills';
import { createConfirmationToken } from './confirm';
import { runChatLoop, type ChatResult, type ProposeOutcome } from './loop';
import type { ChatTurn } from './memory';

// Fiação das dependências reais no loop puro (loop.ts). A orquestração e os contratos de segurança
// (ESCRITA nunca executa; vira confirmação assinada) ficam no loop; aqui só conectamos I/O real.

/** Resolve uma proposta de escrita via allowlist e emite um token de confirmação assinado. */
async function propose(input: Record<string, unknown>): Promise<ProposeOutcome> {
  const intent = typeof input['intent'] === 'string' ? input['intent'] : '';
  const clientSlug =
    typeof input['client_slug'] === 'string' ? input['client_slug'] : 'cliente-exemplo';
  const productSlug = typeof input['product_slug'] === 'string' ? input['product_slug'] : null;
  const campaignId =
    typeof input['meta_campaign_id'] === 'string' ? input['meta_campaign_id'] : null;

  const resolved = resolveNexusAction(intent, clientSlug, productSlug, campaignId);
  if (!resolved.ok) {
    return { result: `Proposta recusada: ${resolved.error}`, isError: true, pending: null };
  }

  const token = await createConfirmationToken({
    intent,
    client_slug: clientSlug,
    product_slug: resolved.resolved.productSlug,
    meta_campaign_id: resolved.resolved.campaignId,
  });
  return {
    result: `Proposta registrada: "${resolved.resolved.action.label}". Aguardando confirmação do operador (não execute nada).`,
    isError: false,
    pending: {
      token,
      label: resolved.resolved.action.label,
      intent,
      client_slug: clientSlug,
      product_slug: resolved.resolved.productSlug,
    },
  };
}

/** Ponto de entrada usado pela rota /api/nexus/chat. */
export async function runChat(history: ChatTurn[], userMessage: string): Promise<ChatResult> {
  return runChatLoop(
    {
      callMessages: (messages) =>
        callMessages({ system: NEXUS_SYSTEM_PROMPT, tools: NEXUS_TOOLS, messages }),
      executeReadTool,
      isReadTool: (name) => READ_TOOL_NAMES.has(name),
      propose,
    },
    history,
    userMessage,
  );
}

export type { ChatResult, PendingConfirmation } from './loop';
