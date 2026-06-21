#!/usr/bin/env node
// Catálogo read-only para as skills `lista-de-clientes` e `lista-de-produtos`.
// Clientes vêm do Supabase (tabela clients, seed). Produtos vêm dos briefs versionados em
// .claude/materiais-das-empresas/<cliente>/produtos/*.json (ADR-0014: catálogo como arquivos).
// Saída: JSON em stdout (skills resumem para humano). Sem escrita — least privilege.
//
// Uso:
//   node --env-file=.env.local scripts/list-catalog.mjs --kind clients
//   node --env-file=.env.local scripts/list-catalog.mjs --kind products --client cliente-exemplo

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { selectRows } from './lib/supabase-rest.mjs';

const MATERIALS_ROOT = '.claude/materiais-das-empresas';

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) out[argv[i]?.replace(/^--/, '')] = argv[i + 1];
  return out;
}

async function listClients() {
  const rows = await selectRows(
    'clients',
    {},
    { columns: 'slug,name,ad_account_id,currency,daily_budget_cap_cents,default_landing_url' },
  );
  return { kind: 'clients', count: rows.length, clients: rows };
}

async function listProducts(slug) {
  if (!slug) throw new Error('--client <slug> é obrigatório para --kind products.');
  const dir = join(MATERIALS_ROOT, slug, 'produtos');
  let files = [];
  try {
    files = (await readdir(dir)).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
  } catch {
    return { kind: 'products', client: slug, count: 0, products: [] };
  }
  const products = [];
  for (const file of files) {
    const brief = JSON.parse(await readFile(join(dir, file), 'utf8'));
    products.push({
      slug: brief.slug ?? file.replace(/\.json$/, ''),
      name: brief.name ?? null,
      type: brief.type ?? null,
      price_cents: brief.price_cents ?? null,
      landing_url: brief.landing_url ?? null,
    });
  }
  return { kind: 'products', client: slug, count: products.length, products };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = args.kind === 'products' ? await listProducts(args.client) : await listClients();
  process.stdout.write(JSON.stringify(result, null, 2) + '\n');
}

main().catch((err) => {
  process.stderr.write(`[list-catalog] ${err.message}\n`);
  process.exit(1);
});
