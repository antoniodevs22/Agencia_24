// Núcleo PURO do tracking: transforma um evento bruto (HOSTIL) em uma linha NO-PII de lp_events.
// Regra de Privacidade (CLAUDE.md / SPEC §10): lp_events NUNCA contém PII — só flags has_email/
// has_phone, utm_*, country, value. A garantia é por **allowlist de saída** (não denylist): a função
// só emite os campos abaixo; qualquer e-mail/telefone enviado pelo cliente é detectado, vira flag e
// é DESCARTADO. Sem I/O — testável isoladamente (pirâmide de testes).

/** Tipos de evento aceitos (allowlist; charset restrito). */
export const EVENT_TYPES = [
  'page_view',
  'view_content',
  'add_to_cart',
  'initiate_checkout',
  'lead',
  'purchase',
  'custom',
] as const;

export type EventType = (typeof EVENT_TYPES)[number];

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

/** Linha NO-PII pronta para lp_events (Supabase) e para o D1 espelho. */
export interface LpEventRow {
  event_id: string;
  landing_page_id: string | null;
  event_type: EventType;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  utm_term: string | null;
  country: string | null;
  value_cents: number | null;
  currency: string | null;
  has_email: boolean;
  has_phone: boolean;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/** String saneada: precisa ser string, é aparada e truncada (limita superfície de abuso). */
function cleanStr(value: unknown, max = 200): string | null {
  if (typeof value !== 'string') return null;
  const s = value.trim();
  return s ? s.slice(0, max) : null;
}

/** Inteiro de centavos não-negativo, ou null. Dinheiro nunca em float. */
function cleanCents(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.trunc(n);
}

function looksLikeEmail(value: unknown): boolean {
  return typeof value === 'string' && EMAIL_RE.test(value);
}

/** Heurística de telefone: ≥8 dígitos numa string (após remover separadores comuns). */
function looksLikePhone(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const digits = value.replace(/[\s()+.-]/g, '');
  return /^\d{8,}$/.test(digits);
}

export interface BuildContext {
  /** País vindo do edge (header cf-ipcountry) — preferido sobre qualquer valor do cliente. */
  country?: string | null;
  /** ID gerado no servidor quando o cliente não envia event_id (idempotência). */
  fallbackEventId: string;
}

export type BuildResult = { ok: true; row: LpEventRow } | { ok: false; error: string };

/**
 * Valida e sanitiza o evento bruto. Detecta presença de e-mail/telefone (vira flag) e os descarta.
 * Retorna erro de fronteira quando o tipo de evento é inválido (entrada hostil).
 */
export function buildLpEvent(raw: unknown, ctx: BuildContext): BuildResult {
  const rec = asRecord(raw);
  if (!rec) return { ok: false, error: 'corpo inválido (objeto esperado)' };

  const eventType = cleanStr(rec['event_type'], 40);
  if (!eventType || !EVENT_TYPES.includes(eventType as EventType)) {
    return { ok: false, error: 'event_type inválido' };
  }

  const lpId = cleanStr(rec['landing_page_id'], 64);
  const landingPageId = lpId && UUID_RE.test(lpId) ? lpId.toLowerCase() : null;

  // UTMs: só a allowlist; valores saneados (iteração sobre a allowlist = nada fora dela vaza).
  const utm = asRecord(rec['utm']) ?? rec; // aceita utm aninhado ou no topo
  const utmOut = {} as Record<(typeof UTM_KEYS)[number], string | null>;
  for (const key of UTM_KEYS) utmOut[key] = cleanStr(utm[key]);

  // País: edge primeiro; só aceita 2 letras.
  const countryRaw = cleanStr(ctx.country, 2) ?? cleanStr(rec['country'], 2);
  const country = countryRaw && /^[A-Za-z]{2}$/.test(countryRaw) ? countryRaw.toUpperCase() : null;

  const currencyRaw = cleanStr(rec['currency'], 3);
  const currency = currencyRaw && /^[A-Za-z]{3}$/.test(currencyRaw) ? currencyRaw.toUpperCase() : null;

  // PII → flag + DESCARTE. Aceita flags explícitas OU detecta nos campos comuns.
  const hasEmail =
    rec['has_email'] === true || looksLikeEmail(rec['email']) || looksLikeEmail(rec['em']);
  const hasPhone =
    rec['has_phone'] === true || looksLikePhone(rec['phone']) || looksLikePhone(rec['ph']);

  const eventId = cleanStr(rec['event_id'], 100) ?? ctx.fallbackEventId;

  return {
    ok: true,
    row: {
      event_id: eventId,
      landing_page_id: landingPageId,
      event_type: eventType as EventType,
      ...utmOut,
      country,
      value_cents: cleanCents(rec['value_cents']),
      currency,
      has_email: Boolean(hasEmail),
      has_phone: Boolean(hasPhone),
    },
  };
}
