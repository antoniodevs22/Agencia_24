import 'server-only';
import { getEnv } from './env';

// Cliente REST server-only do Supabase para o dashboard (ADR-0005). Espelha o helper headless das
// skills (scripts/lib/supabase-rest.mjs): a service_role ignora a RLS deny-by-default, então este é
// o ÚNICO caminho de acesso ao banco — e jamais pode chegar ao browser (por isso `server-only`).

function base(): string {
  return getEnv().SUPABASE_URL.replace(/\/+$/, '');
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  const key = getEnv().SUPABASE_SECRET_KEY;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function ensureOk(res: Response, ctx: string): Promise<Response> {
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Supabase REST ${ctx} falhou (${res.status}): ${body}`);
  }
  return res;
}

export interface SelectOptions {
  columns?: string;
  order?: string;
  limit?: number;
}

/** SELECT tipado via filtros PostgREST crus (ex.: { slug: 'eq.cliente-exemplo' }). */
export async function select<T>(
  table: string,
  filters: Record<string, string> = {},
  { columns = '*', order, limit }: SelectOptions = {},
): Promise<T[]> {
  const url = new URL(`${base()}/rest/v1/${table}`);
  url.searchParams.set('select', columns);
  for (const [k, v] of Object.entries(filters)) url.searchParams.set(k, v);
  if (order) url.searchParams.set('order', order);
  if (limit) url.searchParams.set('limit', String(limit));
  const res = await fetch(url, { headers: headers(), cache: 'no-store' });
  await ensureOk(res, `select ${table}`);
  return (await res.json()) as T[];
}

/** INSERT de uma linha; retorna a representação. */
export async function insert<T>(table: string, row: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${base()}/rest/v1/${table}`, {
    method: 'POST',
    headers: headers({ Prefer: 'return=representation' }),
    body: JSON.stringify(row),
    cache: 'no-store',
  });
  await ensureOk(res, `insert ${table}`);
  const rows = (await res.json()) as T[];
  return rows[0] as T;
}

/**
 * PATCH de linhas que casam os filtros PostgREST (ex.: { landing_page_id: 'eq.<uuid>' }).
 * Exige ≥1 filtro — nunca um UPDATE sem WHERE (defensivo; espelha o `updateRows` headless).
 */
export async function update<T>(
  table: string,
  filters: Record<string, string>,
  patch: Record<string, unknown>,
): Promise<T[]> {
  const entries = Object.entries(filters);
  if (entries.length === 0) throw new Error(`update ${table}: filtro obrigatório (sem UPDATE total).`);
  const url = new URL(`${base()}/rest/v1/${table}`);
  for (const [k, v] of entries) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method: 'PATCH',
    headers: headers({ Prefer: 'return=representation' }),
    body: JSON.stringify(patch),
    cache: 'no-store',
  });
  await ensureOk(res, `update ${table}`);
  return (await res.json()) as T[];
}

/** Chama uma RPC SECURITY DEFINER (service_role tem EXECUTE). */
export async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${base()}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(args),
    cache: 'no-store',
  });
  await ensureOk(res, `rpc ${fn}`);
  return (await res.json()) as T;
}
