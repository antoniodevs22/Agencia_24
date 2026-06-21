// Manifest JSON por execução de skill (SPEC §10): trilha auditável e âncora de idempotência.
// Vai para tentativas-geracao-de-campanhas/<stamp>-<tipo>.json (gitignored — pode conter specs
// detalhados, nunca segredos).

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const MANIFEST_DIR = 'tentativas-geracao-de-campanhas';

/** Carimbo de tempo seguro para nome de arquivo: 2026-06-21T08-30-00-000Z. */
export function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

/** Escreve o manifest e retorna o caminho relativo. */
export async function writeManifest(kind, data) {
  await mkdir(MANIFEST_DIR, { recursive: true });
  const path = join(MANIFEST_DIR, `${stamp()}-${kind}.json`);
  await writeFile(path, JSON.stringify(data, null, 2), 'utf8');
  return path;
}
