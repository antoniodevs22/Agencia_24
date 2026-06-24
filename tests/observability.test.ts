import { describe, expect, it, vi, afterEach } from 'vitest';
import { redactString, redact, resolveRequestId, logger } from '../web/lib/observability/logger';

// Logger NO-PII (Onda 11, ADR-0022): mascara e-mail/telefone/segredos antes de logar; correlation id
// só reusa header de entrada se passar no charset.

describe('redactString', () => {
  it('mascara e-mail e sequências longas de dígitos', () => {
    expect(redactString('contato joao@acme.com agora')).toBe('contato [email] agora');
    expect(redactString('tel 11987654321 fim')).toBe('tel [num] fim');
    expect(redactString('apenas 42 itens')).toBe('apenas 42 itens'); // número curto preservado
  });
});

describe('redact', () => {
  it('remove valores de chaves sensíveis e mascara PII aninhada', () => {
    const out = redact({
      authorization: 'Bearer abc',
      api_key: 'sk-123',
      user: { email: 'a@b.com', name: 'Maria' },
      count: 3,
    }) as Record<string, unknown>;
    expect(out.authorization).toBe('[redacted]');
    expect(out.api_key).toBe('[redacted]');
    expect((out.user as Record<string, unknown>).email).toBe('[email]');
    expect((out.user as Record<string, unknown>).name).toBe('Maria');
    expect(out.count).toBe(3);
  });

  it('limita profundidade e tamanho de array', () => {
    expect(redact({ a: { b: { c: { d: 1 } } } })).toEqual({ a: { b: { c: '[deep]' } } });
    const big = redact(Array.from({ length: 50 }, (_, i) => i)) as unknown[];
    expect(big.length).toBe(20);
  });
});

describe('resolveRequestId', () => {
  it('reusa um id de entrada válido e gera novo para inválido/ausente', () => {
    expect(resolveRequestId('abc12345')).toBe('abc12345');
    expect(resolveRequestId('contém espaço')).not.toBe('contém espaço');
    expect(resolveRequestId(undefined)).toMatch(/[0-9a-f-]{36}/);
  });
});

describe('logger', () => {
  afterEach(() => vi.restoreAllMocks());
  it('emite JSON com level/msg/request_id e sem PII', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    logger.error('falha ao enviar', { request_id: 'req-123456', email: 'x@y.com' });
    const line = JSON.parse(spy.mock.calls[0]?.[0] as string);
    expect(line.level).toBe('error');
    expect(line.request_id).toBe('req-123456');
    expect(line.email).toBe('[email]');
  });
});
