// serialize-landing-page.ts — lê o rascunho de uma landing page no Supabase e gera os artefatos
// (content/content-spec.json, content/messages/pt.json, content/theme.css) que o template
// static-export consome. Rodado com `tsx` (ADR-0017). Persistência só de leitura, via REST.
//
// Uso: tsx scripts/serialize-landing-page.ts --subdomain <sub> --out <buildDir>
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { serializeContentDoc } from '../packages/lp-render/src/index';
import type { ContentDoc, Section, Settings, Theme } from '../packages/lp-render/src/index';

try {
  process.loadEnvFile('.env.local');
} catch {
  // No runner as vars já estão em process.env (fly secrets). Silencioso de propósito.
}

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`env obrigatória ausente: ${name}`);
  return v;
}

const subdomain = arg('subdomain');
const outDir = arg('out');
if (!subdomain || !outDir) {
  console.error('uso: tsx scripts/serialize-landing-page.ts --subdomain <sub> --out <dir>');
  process.exit(2);
}

const base = requireEnv('SUPABASE_URL').replace(/\/+$/, '');
const key = requireEnv('SUPABASE_SECRET_KEY');
const headers = { apikey: key, Authorization: `Bearer ${key}` };

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${base}/rest/v1/${path}`, { headers });
  if (!res.ok) throw new Error(`REST ${path} falhou (${res.status}): ${await res.text()}`);
  return (await res.json()) as T;
}

interface PageRow {
  id: string;
  settings: Settings | null;
  theme: Theme | null;
}
interface SectionRow {
  type: string;
  position: number;
  enabled: boolean;
  fields: Record<string, unknown> | null;
}

const pages = await getJson<PageRow[]>(
  `landing_pages?subdomain=eq.${subdomain}&select=id,settings,theme&limit=1`,
);
const page = pages[0];
if (!page) throw new Error(`landing page não encontrada para subdomain=${subdomain}`);

const sections = await getJson<SectionRow[]>(
  `landing_page_sections?landing_page_id=eq.${page.id}&select=type,position,enabled,fields&order=position.asc`,
);

const doc: ContentDoc = {
  settings:
    page.settings ?? {
      locale: 'pt-BR',
      currency: 'BRL',
      noindex: true,
      checkoutUrl: null,
      priceCents: null,
      trackingId: null,
    },
  theme:
    page.theme ?? {
      colorPrimary: '#2563eb',
      colorBackground: '#0a0a0a',
      colorForeground: '#fafafa',
      colorAccent: '#22c55e',
      fontHeading: 'Inter, sans-serif',
      fontBody: 'Inter, sans-serif',
      radius: '0.5rem',
    },
  sections: sections.map(
    (s): Section => ({
      type: s.type as Section['type'],
      position: s.position,
      enabled: s.enabled,
      fields: (s.fields ?? {}) as Section['fields'],
    }),
  ),
};

const { messages, contentSpec, themeCss } = serializeContentDoc(doc);

const contentDir = join(outDir, 'content');
await mkdir(join(contentDir, 'messages'), { recursive: true });
await writeFile(join(contentDir, 'content-spec.json'), JSON.stringify(contentSpec, null, 2), 'utf8');
await writeFile(join(contentDir, 'messages', 'pt.json'), JSON.stringify(messages, null, 2), 'utf8');
await writeFile(join(contentDir, 'theme.css'), themeCss, 'utf8');

console.log(
  JSON.stringify(
    { subdomain, landing_page_id: page.id, sections: doc.sections.length, out: contentDir },
    null,
    2,
  ),
);
