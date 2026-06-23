import 'server-only';
import { select } from '../supabase';
import type { Campaign } from './types';

const COLUMNS =
  'id,client_id,meta_campaign_id,name,objective,budget_mode,daily_budget_cents,status,created_at';

/** Campanhas de um cliente (mais recentes primeiro). */
export async function listCampaignsByClient(clientId: string): Promise<Campaign[]> {
  return select<Campaign>(
    'campaigns',
    { client_id: `eq.${clientId}` },
    { columns: COLUMNS, order: 'created_at.desc' },
  );
}
