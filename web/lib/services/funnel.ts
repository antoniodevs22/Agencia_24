import 'server-only';
import { select } from '../supabase';
import type { FunnelEvent } from './types';

const COLUMNS =
  'id,analysis_id,level,meta_entity_id,step_order,event_type,count,value_cents,cost_per_event_cents,cvr_from_prev,cvr_from_top';

/** Etapas do funil de uma análise, em ordem (impression → … → purchase). */
export async function listFunnelByAnalysis(analysisId: string): Promise<FunnelEvent[]> {
  return select<FunnelEvent>(
    'funnel_events',
    { analysis_id: `eq.${analysisId}` },
    { columns: COLUMNS, order: 'step_order.asc' },
  );
}
