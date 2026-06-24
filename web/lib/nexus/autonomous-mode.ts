import 'server-only';
import { getClientBySlug } from '../services/clients';
import { insertWatch, selectNarrations, type AutonomousWatchRow } from '../services/watches';
import { ALLOWED_CLIENT_SLUGS } from './skills';
import type { NexusNarration } from '../services/types';

// Modo autônomo do Nexus (Onda 9, ADR-0019). O dashboard cria um `autonomous_watch` para uma tarefa
// longa e lê as narrações que o runner produz. Comunicação entre planos só via banco.

/**
 * Tipos de alvo que o Nexus pode acompanhar (allowlist — string livre NUNCA vira target_kind).
 * `jobField` decide em qual coluna o job observado é gravado (publish vs agent genérico).
 */
export const WATCH_TARGET_KINDS: Record<string, { label: string; jobField: 'publish' | 'agent' }> = {
  landing_publish: { label: 'Publicação de landing page', jobField: 'publish' },
  campaign_create: { label: 'Criação de campanha de tráfego', jobField: 'agent' },
  campaign_activate: { label: 'Ativação de campanha', jobField: 'agent' },
  sales_create: { label: 'Criação de campanha de vendas', jobField: 'agent' },
  analysis: { label: 'Análise de funil', jobField: 'agent' },
};

const SESSION_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface StartWatchInput {
  clientSlug: string;
  targetKind: string;
  /** Job que o watch observa (já enfileirado). IDs internos são UUID. */
  jobId?: string | null;
  /** Alvo (ex.: landing_page_id). */
  targetId?: string | null;
  /** Liga o watch ao browser que vai falar as narrações. */
  sessionId: string;
}

export type StartWatchResult =
  | { ok: true; watch: AutonomousWatchRow }
  | { ok: false; status: number; error: string };

/**
 * Inicia o modo autônomo: valida a fronteira (cliente + target_kind por allowlist + charset de ids)
 * e insere o watch. Na dúvida, recusa.
 */
export async function startWatch(input: StartWatchInput): Promise<StartWatchResult> {
  if (!ALLOWED_CLIENT_SLUGS.includes(input.clientSlug)) {
    return { ok: false, status: 403, error: `cliente não permitido: ${input.clientSlug}` };
  }
  const kind = WATCH_TARGET_KINDS[input.targetKind];
  if (!kind) return { ok: false, status: 400, error: `target_kind não permitido: ${input.targetKind}` };
  if (!SESSION_ID_RE.test(input.sessionId)) {
    return { ok: false, status: 400, error: 'session_id inválido (charset)' };
  }
  if (input.jobId && !UUID_RE.test(input.jobId)) {
    return { ok: false, status: 400, error: 'job_id inválido (charset)' };
  }
  if (input.targetId && !UUID_RE.test(input.targetId)) {
    return { ok: false, status: 400, error: 'target_id inválido (charset)' };
  }

  const client = await getClientBySlug(input.clientSlug);
  if (!client) return { ok: false, status: 404, error: 'client_not_found' };

  const jobId = input.jobId ?? null;
  const watch = await insertWatch({
    clientId: client.id,
    targetKind: input.targetKind,
    targetId: input.targetId ?? null,
    agentJobId: kind.jobField === 'agent' ? jobId : null,
    publishJobId: kind.jobField === 'publish' ? jobId : null,
    sessionId: input.sessionId,
  });
  return { ok: true, watch };
}

/** Narrações novas de uma sessão (para o browser falar). Cursor `after` exclusivo. */
export async function listNarrations(sessionId: string, after?: string): Promise<NexusNarration[]> {
  if (!SESSION_ID_RE.test(sessionId)) return [];
  return selectNarrations(sessionId, after);
}
