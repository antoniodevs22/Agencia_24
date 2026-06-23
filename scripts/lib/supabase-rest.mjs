// Cliente REST mínimo do Supabase para skills HEADLESS.
// Gotcha crítico (CLAUDE.md / SPEC §10): no headless a persistência é via REST + SUPABASE_SECRET_KEY,
// NUNCA via MCP do Supabase. A service_role ignora RLS (deny-by-default), então este módulo é o único
// caminho de escrita das skills. Sem dependências: usa fetch/URL nativos do Node 22.

import { requireEnv } from './env.mjs';

function baseUrl() {
  return requireEnv('SUPABASE_URL').replace(/\/+$/, '');
}

function secret() {
  return requireEnv('SUPABASE_SECRET_KEY');
}

function authHeaders(extra = {}) {
  const key = secret();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function readBody(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
}

async function ensureOk(res, context) {
  if (!res.ok) {
    const body = await readBody(res);
    const detail = typeof body === 'string' ? body : JSON.stringify(body);
    throw new Error(`Supabase REST ${context} falhou (${res.status}): ${detail}`);
  }
  return res;
}

/**
 * Insere linhas em uma tabela (PostgREST). Com `onConflict` + `merge: true` vira upsert
 * idempotente — essencial para re-rodar skills sem duplicar (SPEC §10).
 * Retorna as linhas gravadas (representation).
 */
export async function insertRows(
  table,
  rows,
  { onConflict, merge = false, returning = true } = {},
) {
  const list = Array.isArray(rows) ? rows : [rows];
  if (list.length === 0) return [];
  const url = new URL(`${baseUrl()}/rest/v1/${table}`);
  if (onConflict) url.searchParams.set('on_conflict', onConflict);
  const prefer = [];
  if (returning) prefer.push('return=representation');
  if (merge) prefer.push('resolution=merge-duplicates');
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(prefer.length ? { Prefer: prefer.join(',') } : {}),
    body: JSON.stringify(list),
  });
  await ensureOk(res, `insert ${table}`);
  return returning ? readBody(res) : [];
}

/** Upsert idempotente por chave de conflito. */
export function upsertRows(table, rows, onConflict, opts = {}) {
  return insertRows(table, rows, { onConflict, merge: true, ...opts });
}

/**
 * Atualiza (PATCH) linhas que casam os filtros PostgREST (ex.: { meta_campaign_id: 'eq.120...' }).
 * Exige ≥1 filtro — nunca um UPDATE sem WHERE (defensivo). Retorna as linhas afetadas.
 */
export async function updateRows(table, filters, patch, { returning = true } = {}) {
  const entries = Object.entries(filters ?? {});
  if (entries.length === 0) throw new Error(`updateRows ${table}: filtro obrigatório (sem UPDATE total).`);
  const url = new URL(`${baseUrl()}/rest/v1/${table}`);
  for (const [k, v] of entries) url.searchParams.set(k, v);
  const res = await fetch(url, {
    method: 'PATCH',
    headers: authHeaders(returning ? { Prefer: 'return=representation' } : {}),
    body: JSON.stringify(patch),
  });
  await ensureOk(res, `update ${table}`);
  return returning ? readBody(res) : [];
}

/** SELECT via filtros PostgREST crus (ex.: { slug: 'eq.cliente-exemplo' }). */
export async function selectRows(table, filters = {}, { columns = '*', limit } = {}) {
  const url = new URL(`${baseUrl()}/rest/v1/${table}`);
  url.searchParams.set('select', columns);
  for (const [k, v] of Object.entries(filters)) url.searchParams.set(k, v);
  if (limit) url.searchParams.set('limit', String(limit));
  const res = await fetch(url, { headers: authHeaders() });
  await ensureOk(res, `select ${table}`);
  return readBody(res);
}

/** Chama uma RPC (SECURITY DEFINER). Service_role tem EXECUTE; anon/authenticated não. */
export async function rpc(fn, args = {}) {
  const url = `${baseUrl()}/rest/v1/rpc/${fn}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(args),
  });
  await ensureOk(res, `rpc ${fn}`);
  return readBody(res);
}

/**
 * Sobe bytes para um bucket de storage. `ad-ingest` é PÚBLICO de propósito: a Meta busca a
 * imagem do criativo por URL pública (ADR-0003). Use upsert para re-rodar sem erro de conflito.
 */
export async function uploadObject(bucket, path, bytes, contentType, { upsert = true } = {}) {
  const url = `${baseUrl()}/storage/v1/object/${bucket}/${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      apikey: secret(),
      Authorization: `Bearer ${secret()}`,
      'Content-Type': contentType,
      'x-upsert': String(upsert),
    },
    body: bytes,
  });
  await ensureOk(res, `upload ${bucket}/${path}`);
  return publicObjectUrl(bucket, path);
}

/** URL pública de um objeto (válida para buckets públicos: landing-assets, ad-ingest). */
export function publicObjectUrl(bucket, path) {
  return `${baseUrl()}/storage/v1/object/public/${bucket}/${path}`;
}

/** Registra uma mutação em operation_logs (auditoria; SPEC §10: operation_logs por mutação). */
export async function logOperation({
  clientId,
  entityType,
  entityId,
  action,
  actor,
  summary,
  details,
}) {
  return insertRows(
    'operation_logs',
    {
      client_id: clientId ?? null,
      entity_type: entityType,
      entity_id: entityId != null ? String(entityId) : null,
      action,
      actor: actor ?? 'skill',
      summary: summary ?? null,
      details: details ?? null,
    },
    { returning: false },
  );
}

/** Resolve um cliente pelo slug; aborta se não existir (fronteira de validação). */
export async function getClientBySlug(slug) {
  const rows = await selectRows('clients', { slug: `eq.${slug}` }, { limit: 1 });
  const client = Array.isArray(rows) ? rows[0] : undefined;
  if (!client) throw new Error(`Cliente não encontrado para slug: ${slug}`);
  return client;
}
