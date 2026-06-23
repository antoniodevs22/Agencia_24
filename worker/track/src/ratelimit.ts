// Rate limit por IP com janela fixa (KV). Helpers PUROS testáveis; o I/O fica no index.
// Fail-open SÓ no rate limit (como no dashboard, ADR-0006): sem KV, não derruba o tracking.

/** Chave de janela fixa: IP + bucket de tempo. Mesmo IP no mesmo bucket compartilha o contador. */
export function windowKey(ip: string, nowMs: number, windowSec: number): string {
  const bucket = Math.floor(nowMs / 1000 / windowSec);
  return `rl:${ip}:${bucket}`;
}

/** True se a contagem (já incluindo a request atual) ainda cabe no teto. */
export function isWithinLimit(count: number, max: number): boolean {
  return count <= max;
}

/** Inteiro de env com fallback seguro (nunca confia em valor de configuração ausente/sujo). */
export function intEnv(value: string | undefined, fallback: number): number {
  const n = value !== undefined ? Number(value) : NaN;
  return Number.isInteger(n) && n > 0 ? n : fallback;
}
