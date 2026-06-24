// Frame de revisão (Onda 9, SPEC-014 / ADR-0020). PURO e sem I/O → testável e reusável.
// Monta o que o Nexus "olha" na fase reviewing: uma URL opcional (capturável por screenshot, com
// SSRF-guard no script) + fatos SANEADOS do resultado do job. Fatos são DADO, nunca instrução.

export interface ReviewFrame {
  /** URL pública a capturar (só quando há tela a revisar). null quando não aplicável. */
  url: string | null;
  /** Tipo de alvo (ex.: landing_publish) — contextualiza a opinião. */
  kind: string;
  /** Fatos curtos e saneados do resultado, em texto. */
  factsText: string;
}

/** Sufixo de domínio permitido para captura (placeholder do template; trocar ao operar). */
export const ALLOWED_SCREENSHOT_SUFFIX = '.example.com';

/** Uma URL é candidata a screenshot? https + host terminando no sufixo permitido, sem credenciais. */
export function isScreenshotableUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  return u.hostname.endsWith(ALLOWED_SCREENSHOT_SUFFIX);
}

export interface ReviewInput {
  targetKind: string;
  /** Resultado estruturado do job observado (já saneado pelo runner). */
  result?: Record<string, unknown> | null;
  url?: string | null;
}

function pickFacts(result: Record<string, unknown> | null | undefined): string[] {
  if (!result) return [];
  const facts: string[] = [];
  // Allowlist de chaves de fato (nunca despejar o objeto inteiro — evita injeção/PII).
  const KEYS: Array<[string, string]> = [
    ['status', 'status'],
    ['deploy_status', 'deploy'],
    ['sections', 'seções'],
    ['url', 'url'],
    ['subdomain', 'subdomínio'],
    ['price_cents', 'preço (centavos)'],
  ];
  for (const [key, label] of KEYS) {
    const v = result[key];
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      facts.push(`${label}: ${v}`);
    }
  }
  return facts;
}

/** Monta o frame de revisão a partir do alvo + resultado. PURO. */
export function buildReviewFrame(input: ReviewInput): ReviewFrame {
  const facts = pickFacts(input.result);
  return {
    url: isScreenshotableUrl(input.url) ? (input.url as string) : null,
    kind: input.targetKind,
    factsText: facts.length ? facts.join(' · ') : 'sem fatos estruturados',
  };
}
