import 'server-only';
import { select, insert } from '../supabase';
import type { AgentJob, JobKind } from './types';

const COLUMNS = 'id,client_id,skill,kind,status,created_at,finished_at,error';

/** Jobs mais recentes da fila (todas as contas). */
export async function listRecentJobs(limit = 20): Promise<AgentJob[]> {
  return select<AgentJob>('agent_jobs', {}, { columns: COLUMNS, order: 'created_at.desc', limit });
}

export interface EnqueueInput {
  clientId: string | null;
  /** Alvo landing page (jobs de landing usam o índice único parcial (landing_page_id, kind)). */
  landingPageId?: string | null;
  skill: string;
  kind: JobKind;
  args?: Record<string, unknown>;
  requestedBy?: string;
}

/**
 * Enfileira um job (SPEC §10): o dashboard NUNCA executa skill — só insere em agent_jobs com
 * status 'pending'. O runner (Onda 3) claima e executa. O índice único parcial do banco barra
 * duplicados ativos por (client_id,kind) e (landing_page_id,kind). Base para as tools de escrita
 * do Nexus (Onda 7) e o publish do editor (Onda 9).
 */
export async function enqueueJob(input: EnqueueInput): Promise<AgentJob> {
  return insert<AgentJob>('agent_jobs', {
    client_id: input.clientId,
    landing_page_id: input.landingPageId ?? null,
    skill: input.skill,
    kind: input.kind,
    args: input.args ?? {},
    status: 'pending',
  });
}
