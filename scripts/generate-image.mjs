#!/usr/bin/env node
// Gera 1 imagem de criativo via OpenAI (gpt-image-1), sobe ao bucket PÚBLICO `ad-ingest`
// (a Meta busca a imagem por URL pública — ADR-0003) e registra em `generated_images`.
// Saída: JSON em stdout { generated_image_id, public_url, storage_bucket, storage_path, width, height }.
//
// Uso:
//   node --env-file=.env.local scripts/generate-image.mjs \
//     --client cliente-exemplo --angle autoridade --aspect square --prompt "..."
//
// Usado pela skill `image-generate`. Headless-safe (sem prompts), idempotente por caminho (upsert).

import { requireEnv } from './lib/env.mjs';
import { getClientBySlug, insertRows, uploadObject } from './lib/supabase-rest.mjs';
import { stamp } from './lib/manifest.mjs';

const BUCKET = 'ad-ingest';

// Meta recomenda 1:1 e 4:5 para feed; mapeamos para tamanhos suportados pelo gpt-image-1.
const ASPECTS = {
  square: { size: '1024x1024', width: 1024, height: 1024 },
  portrait: { size: '1024x1536', width: 1024, height: 1536 },
  landscape: { size: '1536x1024', width: 1536, height: 1024 },
};

// Estimativa grosseira de custo (USD) por tamanho — só telemetria, não cobrança.
const COST_USD = { '1024x1024': 0.04, '1024x1536': 0.06, '1536x1024': 0.06 };

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    if (!key?.startsWith('--')) throw new Error(`Argumento inválido: ${key}`);
    out[key.slice(2)] = argv[i + 1];
  }
  return out;
}

async function generateImageBase64(prompt, size) {
  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${requireEnv('OPENAI_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: 'gpt-image-1', prompt, size, n: 1 }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`OpenAI images falhou (${res.status}): ${body}`);
  }
  const json = await res.json();
  const b64 = json?.data?.[0]?.b64_json;
  if (!b64) throw new Error('OpenAI não retornou b64_json.');
  return b64;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const slug = args.client;
  const angle = args.angle ?? 'generic';
  const prompt = args.prompt;
  const aspectKey = args.aspect ?? 'square';
  if (!slug) throw new Error('--client <slug> é obrigatório.');
  if (!prompt) throw new Error('--prompt <texto> é obrigatório.');
  const aspect = ASPECTS[aspectKey];
  if (!aspect) throw new Error(`--aspect inválido: ${aspectKey} (use square|portrait|landscape).`);

  const client = await getClientBySlug(slug);

  const b64 = await generateImageBase64(prompt, aspect.size);
  const bytes = Buffer.from(b64, 'base64');

  const storagePath = `${slug}/${stamp()}-${angle}.png`;
  const publicUrl = await uploadObject(BUCKET, storagePath, bytes, 'image/png', { upsert: true });

  const [row] = await insertRows(
    'generated_images',
    {
      client_id: client.id,
      storage_bucket: BUCKET,
      storage_path: storagePath,
      width: aspect.width,
      height: aspect.height,
      model: 'gpt-image-1',
      prompt,
      aspect: aspectKey,
      cost_usd_estimate: COST_USD[aspect.size] ?? null,
    },
    { onConflict: 'storage_bucket,storage_path', merge: true },
  );

  process.stdout.write(
    JSON.stringify({
      generated_image_id: row.id,
      public_url: publicUrl,
      storage_bucket: BUCKET,
      storage_path: storagePath,
      width: aspect.width,
      height: aspect.height,
    }) + '\n',
  );
}

main().catch((err) => {
  process.stderr.write(`[generate-image] ${err.message}\n`);
  process.exit(1);
});
