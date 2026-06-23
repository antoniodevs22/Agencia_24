import 'server-only';
import { select } from '../supabase';
import type { Client } from './types';

const COLUMNS =
  'id,slug,name,ad_account_id,currency,daily_budget_cap_cents,default_landing_url,created_at';

/** Lista todos os clientes operados pela agência (SPEC §6). */
export async function listClients(): Promise<Client[]> {
  return select<Client>('clients', {}, { columns: COLUMNS, order: 'name.asc' });
}

/** Resolve um cliente pelo slug; null se não existir. */
export async function getClientBySlug(slug: string): Promise<Client | null> {
  const rows = await select<Client>(
    'clients',
    { slug: `eq.${slug}` },
    { columns: COLUMNS, limit: 1 },
  );
  return rows[0] ?? null;
}
