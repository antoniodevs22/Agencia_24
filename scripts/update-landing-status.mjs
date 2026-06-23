// update-landing-status.mjs — patcha o status de uma landing page após o publish (REST headless).
// Uso: node scripts/update-landing-status.mjs --subdomain <s> --status deployed|failed [--url <u>]
import { selectRows, logOperation } from './lib/supabase-rest.mjs';
import { requireEnv } from './lib/env.mjs';

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const subdomain = arg('subdomain');
const status = arg('status');
const url = arg('url');
if (!subdomain || !['deployed', 'failed', 'building'].includes(status)) {
  console.error('uso: update-landing-status.mjs --subdomain <s> --status deployed|failed|building [--url <u>]');
  process.exit(2);
}

const rows = await selectRows('landing_pages', { subdomain: `eq.${subdomain}` }, { columns: 'id,client_id', limit: 1 });
const page = Array.isArray(rows) ? rows[0] : undefined;
if (!page) {
  console.error(`landing page não encontrada: ${subdomain}`);
  process.exit(1);
}

const patch = { status, draft_status: status === 'deployed' ? 'ready' : 'editing' };
if (status === 'deployed') patch.ssl_status = 'active';
if (url) patch.url = url;

const base = requireEnv('SUPABASE_URL').replace(/\/+$/, '');
const key = requireEnv('SUPABASE_SECRET_KEY');
const res = await fetch(`${base}/rest/v1/landing_pages?id=eq.${page.id}`, {
  method: 'PATCH',
  headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
  body: JSON.stringify(patch),
});
if (!res.ok) {
  console.error(`patch falhou (${res.status}): ${await res.text()}`);
  process.exit(1);
}

await logOperation({
  clientId: page.client_id,
  entityType: 'landing_page',
  entityId: page.id,
  action: 'update',
  actor: 'skill',
  summary: `publish ${status}${url ? ` → ${url}` : ''}`,
});

console.log(JSON.stringify({ landing_page_id: page.id, subdomain, status, url: url ?? null }, null, 2));
