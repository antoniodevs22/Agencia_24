import 'server-only';
import { select } from '../supabase';
import type { LandingPage } from './types';

const COLUMNS =
  'id,client_id,subdomain,url,price_cents,noindex,status,draft_status,created_at';

/** Landing pages mais recentes (todas as contas). */
export async function listLandingPages(limit = 50): Promise<LandingPage[]> {
  return select<LandingPage>('landing_pages', {}, { columns: COLUMNS, order: 'created_at.desc', limit });
}
