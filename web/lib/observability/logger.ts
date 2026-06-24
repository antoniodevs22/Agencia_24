// Logger estruturado NO-PII (Onda 11, ADR-0022). Único caminho de log da API. Emite JSON com level +
// request_id + msg + campos extras SANEADOS. `redact()` remove e-mail/telefone/segredos por defesa em
// profundidade (a fonte já não deveria conter PII). PURO o suficiente para testar (só usa console).

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Sequências longas de dígitos (telefone/cartão/ids sensíveis). Mantém números curtos (counts).
const LONG_DIGITS_RE = /\b\d{7,}\b/g;
// Chaves cujo VALOR nunca deve ser logado (segredo/credencial), por nome.
const SECRET_KEY_RE = /(secret|token|password|api[_-]?key|authorization|cookie)/i;

/** Mascara PII/segredo em uma string. */
export function redactString(s: string): string {
  return s.replace(EMAIL_RE, '[email]').replace(LONG_DIGITS_RE, '[num]');
}

/**
 * Sanitiza um valor para log: strings mascaradas; chaves sensíveis viram '[redacted]'; objetos
 * percorridos rasos (profundidade limitada). NUNCA propaga e-mail/telefone/segredo.
 */
export function redact(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (typeof value === 'string') return redactString(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (depth >= 3) return '[deep]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEY_RE.test(k) ? '[redacted]' : redact(v, depth + 1);
    }
    return out;
  }
  return '[unloggable]';
}

export interface LogFields {
  request_id?: string;
  [key: string]: unknown;
}

function emit(level: LogLevel, msg: string, fields: LogFields = {}): void {
  const line = {
    ts: new Date().toISOString(),
    level,
    msg: redactString(String(msg)).slice(0, 500),
    ...(redact(fields) as Record<string, unknown>),
  };
  const sink = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  sink(JSON.stringify(line));
}

export const logger = {
  debug: (msg: string, fields?: LogFields) => emit('debug', msg, fields),
  info: (msg: string, fields?: LogFields) => emit('info', msg, fields),
  warn: (msg: string, fields?: LogFields) => emit('warn', msg, fields),
  error: (msg: string, fields?: LogFields) => emit('error', msg, fields),
};

const REQUEST_ID_RE = /^[A-Za-z0-9_-]{8,128}$/;

/**
 * Resolve o correlation id: reusa um `x-request-id` de entrada SE passar no charset (não confiar
 * cegamente no header do cliente), senão gera um UUID novo.
 */
export function resolveRequestId(incoming: string | undefined | null): string {
  if (incoming && REQUEST_ID_RE.test(incoming)) return incoming;
  return crypto.randomUUID();
}
