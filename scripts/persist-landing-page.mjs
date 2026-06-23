// persist-landing-page.mjs — grava o RASCUNHO de uma landing page no Supabase e enfileira o publish.
// Headless: REST + SUPABASE_SECRET_KEY (ADR-0007/0015). O conteúdo vive no banco (landing_pages +
// landing_page_sections), NÃO em arquivos. Nasce noindex=true (preview); go-live é manual (ADR-0012).
//
// Entrada (stdin JSON):
// { "client_slug": "...", "product_slug": "...|null", "subdomain": "...",
//   "content_doc": { settings, theme, sections[] } }   // ContentDoc do @template/lp-render
//
// Idempotente: upsert de landing_pages por `subdomain` e de sections por (landing_page_id, type);
// o job landing_publish é dedup pelo índice único parcial (landing_page_id, kind).

import {
  getClientBySlug,
  selectRows,
  insertRows,
  upsertRows,
  logOperation,
} from './lib/supabase-rest.mjs';
import { writeManifest } from './lib/manifest.mjs';

function readStdin() {
  return new Promise((resolve, reject) => {
    let buf = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (c) => (buf += c));
    process.stdin.on('end', () => resolve(buf));
    process.stdin.on('error', reject);
  });
}

function fail(msg) {
  console.error(`persist-landing-page: ${msg}`);
  process.exit(1);
}

const DOMAIN = 'example.com'; // placeholder do template (trocar ao operar)

const raw = await readStdin();
let input;
try {
  input = JSON.parse(raw);
} catch {
  fail('stdin não é JSON válido');
}

const { client_slug, product_slug, subdomain, content_doc } = input;
if (!client_slug || !subdomain || !content_doc?.sections) {
  fail('faltam campos obrigatórios: client_slug, subdomain, content_doc.sections');
}
if (!/^[a-z0-9-]+$/.test(subdomain)) fail(`subdomain inválido: ${subdomain}`);

const client = await getClientBySlug(client_slug);

// Resolve product_id (opcional) pelo slug.
let productId = null;
if (product_slug) {
  const rows = await selectRows(
    'products',
    { client_id: `eq.${client.id}`, slug: `eq.${product_slug}` },
    { columns: 'id', limit: 1 },
  );
  productId = Array.isArray(rows) && rows[0] ? rows[0].id : null;
}

const settings = content_doc.settings ?? {};
const fqdn = `${subdomain}.${DOMAIN}`;
const url = `https://${fqdn}`;

// 1) Upsert do rascunho (sempre noindex=true; status draft/ready).
const [page] = await upsertRows(
  'landing_pages',
  {
    client_id: client.id,
    product_id: productId,
    subdomain,
    fqdn,
    url,
    settings,
    theme: content_doc.theme ?? {},
    price_cents: settings.priceCents ?? null,
    checkout_url: settings.checkoutUrl ?? null,
    noindex: true,
    status: 'draft',
    draft_status: 'ready',
  },
  'subdomain',
);
console.error(`persist-landing-page: landing_page ${page.id} (${subdomain}) rascunho gravado`);

// 2) Upsert das seções (uma linha por seção; idempotente por (landing_page_id, type)).
const sectionRows = content_doc.sections.map((s) => ({
  landing_page_id: page.id,
  type: s.type,
  position: s.position ?? 0,
  enabled: s.enabled ?? true,
  fields: s.fields ?? {},
}));
await upsertRows('landing_page_sections', sectionRows, 'landing_page_id,type', { returning: false });
console.error(`persist-landing-page: ${sectionRows.length} seções gravadas`);

// 3) Enfileira o job de publish (dedup pelo índice único parcial (landing_page_id, kind)).
let publishJobId = null;
let publishEnqueued = false;
try {
  const [job] = await insertRows('agent_jobs', {
    client_id: client.id,
    landing_page_id: page.id,
    skill: 'publish-landing-page-cliente-exemplo',
    kind: 'landing_publish',
    args: { subdomain },
    status: 'pending',
  });
  publishJobId = job.id;
  publishEnqueued = true;
} catch (e) {
  // 409 = já existe um landing_publish ativo p/ esta página (idempotente — não duplica).
  if (/409|duplicate|unique/i.test(String(e.message))) {
    console.error('persist-landing-page: já há um landing_publish ativo (dedup) — ok');
  } else {
    throw e;
  }
}

await logOperation({
  clientId: client.id,
  entityType: 'landing_page',
  entityId: page.id,
  action: 'create',
  actor: 'skill',
  summary: `rascunho ${subdomain} (noindex) + publish ${publishEnqueued ? 'enfileirado' : 'já ativo'}`,
  details: { subdomain, sections: sectionRows.length, publish_job_id: publishJobId },
});

const manifestPath = await writeManifest('landing-page', {
  client_slug,
  product_slug: product_slug ?? null,
  subdomain,
  landing_page_id: page.id,
  sections: sectionRows.length,
  publish_job_id: publishJobId,
  noindex: true,
});

console.log(
  JSON.stringify(
    {
      landing_page_id: page.id,
      subdomain,
      url,
      sections: sectionRows.length,
      publish_job_id: publishJobId,
      publish_enqueued: publishEnqueued,
      manifest: manifestPath,
      noindex: true,
    },
    null,
    2,
  ),
);
