// Carregamento e validação de env para scripts headless de skill.
// Fronteira de confiança: nada é usado sem passar por aqui (Regra de Segurança §validação).
// No runner (Fly) as vars vêm de `fly secrets` (já em process.env); localmente carregamos
// .env.local sob demanda via API nativa do Node (sem dependência externa).

let localEnvLoaded = false;

/** Carrega .env.local na process.env uma única vez, se o arquivo existir. */
export function loadLocalEnv() {
  if (localEnvLoaded) return;
  localEnvLoaded = true;
  try {
    // process.loadEnvFile (Node >=22) resolve relativo ao cwd (raiz do repo nas skills).
    process.loadEnvFile('.env.local');
  } catch {
    // Ausente em produção/runner — as vars já estão em process.env. Silencioso de propósito.
  }
}

/** Retorna a env obrigatória ou aborta com mensagem clara (nunca loga o valor). */
export function requireEnv(name) {
  loadLocalEnv();
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
  }
  return value;
}

/** Retorna a env opcional (ou undefined). */
export function optionalEnv(name) {
  loadLocalEnv();
  const value = process.env[name];
  return value && value.trim() !== '' ? value : undefined;
}
