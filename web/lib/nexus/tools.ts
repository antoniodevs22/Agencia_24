import 'server-only';
import type { ToolDef } from './anthropic';
import { listClients, getClientBySlug } from '../services/clients';
import { listCampaignsByClient } from '../services/campaigns';
import { listAnalysesByClient } from '../services/analyses';
import { listFunnelByAnalysis } from '../services/funnel';

// Catálogo de tools do Nexus. LEITURA executa direto (least privilege: sem writes aqui).
// ESCRITA é só "propose_action" — tratada no chat loop (vira confirmação em dois turnos).

export const NEXUS_TOOLS: ToolDef[] = [
  {
    name: 'list_clients',
    description: 'Lista os clientes da agência (slug, nome, moeda, teto de orçamento diário).',
    input_schema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'get_campaigns',
    description: 'Lista as campanhas de um cliente pelo slug.',
    input_schema: {
      type: 'object',
      properties: { client_slug: { type: 'string', description: 'slug do cliente' } },
      required: ['client_slug'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_recent_analyses',
    description: 'Lista as análises mais recentes de um cliente (veredito, objetivo, resumo).',
    input_schema: {
      type: 'object',
      properties: { client_slug: { type: 'string' } },
      required: ['client_slug'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_latest_funnel',
    description: 'Funil de 7 etapas da análise mais recente de um cliente (contagens e CVR).',
    input_schema: {
      type: 'object',
      properties: { client_slug: { type: 'string' } },
      required: ['client_slug'],
      additionalProperties: false,
    },
  },
  {
    name: 'propose_action',
    description:
      'Propõe uma ação de ESCRITA (criar campanha, criar/publicar landing, analisar, resumir). ' +
      'Não executa: gera uma confirmação que o operador precisa aprovar. Use a intent exata da lista.',
    input_schema: {
      type: 'object',
      properties: {
        intent: { type: 'string', description: 'chave da intenção permitida' },
        client_slug: { type: 'string' },
        product_slug: { type: 'string', description: 'opcional; só para criar campanha/landing' },
      },
      required: ['intent'],
      additionalProperties: false,
    },
  },
];

export const READ_TOOL_NAMES = new Set([
  'list_clients',
  'get_campaigns',
  'get_recent_analyses',
  'get_latest_funnel',
]);

function str(input: Record<string, unknown>, key: string): string {
  const v = input[key];
  return typeof v === 'string' ? v : '';
}

/**
 * Executa uma tool de LEITURA e devolve JSON compacto (string) para o tool_result.
 * Resolve client_slug → id server-side. Em erro, devolve uma mensagem (o caller marca is_error).
 */
export async function executeReadTool(
  name: string,
  input: Record<string, unknown>,
): Promise<string> {
  if (name === 'list_clients') {
    const clients = await listClients();
    return JSON.stringify(
      clients.map((c) => ({
        slug: c.slug,
        name: c.name,
        currency: c.currency,
        daily_budget_cap_cents: c.daily_budget_cap_cents,
      })),
    );
  }

  const clientSlug = str(input, 'client_slug');
  const client = clientSlug ? await getClientBySlug(clientSlug) : null;
  if (!client) return JSON.stringify({ error: `cliente não encontrado: ${clientSlug}` });

  if (name === 'get_campaigns') {
    const rows = await listCampaignsByClient(client.id);
    return JSON.stringify(
      rows.map((r) => ({
        name: r.name,
        objective: r.objective,
        status: r.status,
        daily_budget_cents: r.daily_budget_cents,
      })),
    );
  }

  if (name === 'get_recent_analyses') {
    const rows = await listAnalysesByClient(client.id, 5);
    return JSON.stringify(
      rows.map((r) => ({
        verdict: r.overall_verdict,
        objective: r.objective,
        summary: r.summary,
        created_at: r.created_at,
      })),
    );
  }

  if (name === 'get_latest_funnel') {
    const analyses = await listAnalysesByClient(client.id, 1);
    const latest = analyses[0];
    if (!latest) return JSON.stringify({ funnel: [], note: 'sem análises ainda' });
    const funnel = await listFunnelByAnalysis(latest.id);
    return JSON.stringify({
      analysis_verdict: latest.overall_verdict,
      funnel: funnel.map((f) => ({
        step: f.step_order,
        event: f.event_type,
        count: f.count,
        cvr_from_prev: f.cvr_from_prev,
      })),
    });
  }

  return JSON.stringify({ error: `tool de leitura desconhecida: ${name}` });
}
