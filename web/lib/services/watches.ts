import 'server-only';
import { select, insert } from '../supabase';
import type { NexusNarration } from './types';

// Acesso server-side a autonomous_watches / nexus_narrations (Onda 9). Escrita só via service_role
// (RLS deny-by-default). O dashboard ESCREVE o watch e LÊ as narrações; o runner avança a fase.

export interface AutonomousWatchRow {
  id: string;
  client_id: string | null;
  target_kind: string;
  target_id: string | null;
  agent_job_id: string | null;
  publish_job_id: string | null;
  session_id: string | null;
  phase: string;
  created_at: string;
}

export interface InsertWatchInput {
  clientId: string | null;
  targetKind: string;
  targetId?: string | null;
  agentJobId?: string | null;
  publishJobId?: string | null;
  sessionId: string;
}

/** Cria um watch (fase inicial 'watching'). */
export async function insertWatch(input: InsertWatchInput): Promise<AutonomousWatchRow> {
  return insert<AutonomousWatchRow>('autonomous_watches', {
    client_id: input.clientId,
    target_kind: input.targetKind,
    target_id: input.targetId ?? null,
    agent_job_id: input.agentJobId ?? null,
    publish_job_id: input.publishJobId ?? null,
    session_id: input.sessionId,
    phase: 'watching',
  });
}

const NARRATION_COLUMNS = 'id,watch_id,session_id,text,kind,image_path,created_at';

/** Narrações novas de uma sessão (cursor `after` exclusivo), em ordem cronológica. */
export async function selectNarrations(
  sessionId: string,
  afterIso?: string,
  limit = 20,
): Promise<NexusNarration[]> {
  const filters: Record<string, string> = { session_id: `eq.${sessionId}` };
  if (afterIso) filters['created_at'] = `gt.${afterIso}`;
  return select<NexusNarration>('nexus_narrations', filters, {
    columns: NARRATION_COLUMNS,
    order: 'created_at.asc',
    limit,
  });
}
