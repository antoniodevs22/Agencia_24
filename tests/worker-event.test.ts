import { describe, expect, it } from 'vitest';
import { buildLpEvent, EVENT_TYPES } from '../worker/track/src/event';

// O contrato crítico (SPEC §10): lp_events NUNCA contém PII. Garantimos por allowlist de saída.
const CTX = { country: 'BR', fallbackEventId: 'fallback-id' };

// Conjunto exato de chaves que PODEM existir numa linha lp_events (allowlist).
const ALLOWED_KEYS = new Set([
  'event_id',
  'landing_page_id',
  'event_type',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'country',
  'value_cents',
  'currency',
  'has_email',
  'has_phone',
]);

describe('buildLpEvent — NO-PII', () => {
  it('rejeita event_type fora da allowlist', () => {
    const r = buildLpEvent({ event_type: 'drop_table' }, CTX);
    expect(r.ok).toBe(false);
  });

  it('aceita todos os event_types da allowlist', () => {
    for (const t of EVENT_TYPES) {
      expect(buildLpEvent({ event_type: t }, CTX).ok).toBe(true);
    }
  });

  it('NUNCA emite e-mail/telefone: vira flag e o valor é descartado', () => {
    const r = buildLpEvent(
      { event_type: 'lead', email: 'joao@example.com', phone: '+55 11 99999-8888' },
      CTX,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.row.has_email).toBe(true);
    expect(r.row.has_phone).toBe(true);
    // A linha inteira não pode conter o e-mail/telefone em lugar nenhum.
    const serialized = JSON.stringify(r.row);
    expect(serialized).not.toContain('joao@example.com');
    expect(serialized).not.toContain('99999');
    // E só pode ter as chaves da allowlist.
    for (const k of Object.keys(r.row)) expect(ALLOWED_KEYS.has(k)).toBe(true);
  });

  it('mantém só UTMs da allowlist e ignora chaves extras (não vaza dados arbitrários)', () => {
    const r = buildLpEvent(
      {
        event_type: 'page_view',
        utm: { utm_source: 'meta', utm_medium: 'cpc', evil: 'secret@pii.com' },
      },
      CTX,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.row.utm_source).toBe('meta');
    expect(r.row.utm_medium).toBe('cpc');
    expect(JSON.stringify(r.row)).not.toContain('secret@pii.com');
  });

  it('prefere o país do edge e normaliza moeda/centavos', () => {
    const r = buildLpEvent(
      { event_type: 'purchase', country: 'us', currency: 'brl', value_cents: '19900' },
      { country: 'PT', fallbackEventId: 'x' },
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.row.country).toBe('PT'); // edge ganha do cliente
    expect(r.row.currency).toBe('BRL');
    expect(r.row.value_cents).toBe(19900);
  });

  it('descarta value_cents inválido e landing_page_id não-uuid', () => {
    const r = buildLpEvent(
      { event_type: 'purchase', value_cents: -5, landing_page_id: 'not-a-uuid' },
      CTX,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.row.value_cents).toBeNull();
    expect(r.row.landing_page_id).toBeNull();
  });

  it('usa o fallbackEventId quando o cliente não envia event_id', () => {
    const r = buildLpEvent({ event_type: 'page_view' }, CTX);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.row.event_id).toBe('fallback-id');
  });
});
