import 'server-only';
import { select } from '../supabase';
import type { Analysis } from './types';

const COLUMNS =
  'id,client_id,objective,overall_verdict,summary,window_start,window_stop,created_at';

/** Análises mais recentes (todas as contas). */
export async function listRecentAnalyses(limit = 20): Promise<Analysis[]> {
  return select<Analysis>('analyses', {}, { columns: COLUMNS, order: 'created_at.desc', limit });
}

/** Análises de um cliente específico. */
export async function listAnalysesByClient(clientId: string, limit = 20): Promise<Analysis[]> {
  return select<Analysis>(
    'analyses',
    { client_id: `eq.${clientId}` },
    { columns: COLUMNS, order: 'created_at.desc', limit },
  );
}
