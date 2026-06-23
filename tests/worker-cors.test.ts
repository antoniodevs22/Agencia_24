import { describe, expect, it } from 'vitest';
import { corsHeaders, isAllowedOrigin } from '../worker/track/src/cors';
import { intEnv, isWithinLimit, windowKey } from '../worker/track/src/ratelimit';

// CORS por sufixo (Regra de Segurança §superfícies públicas): só https *.example.com.
describe('isAllowedOrigin', () => {
  const suffix = '.example.com';

  it('aceita o apex e subdomínios https', () => {
    expect(isAllowedOrigin('https://example.com', suffix)).toBe(true);
    expect(isAllowedOrigin('https://cliente-exemplo.example.com', suffix)).toBe(true);
  });

  it('rejeita http, outros domínios e ataques de sufixo', () => {
    expect(isAllowedOrigin('http://example.com', suffix)).toBe(false); // sem https
    expect(isAllowedOrigin('https://evil.com', suffix)).toBe(false);
    expect(isAllowedOrigin('https://example.com.evil.com', suffix)).toBe(false);
    expect(isAllowedOrigin('https://notexample.com', suffix)).toBe(false); // não é sufixo pontuado
    expect(isAllowedOrigin(null, suffix)).toBe(false);
    expect(isAllowedOrigin('lixo', suffix)).toBe(false);
  });

  it('reflete a origem permitida (nunca *) e sempre varia por Origin', () => {
    const ok = corsHeaders('https://x.example.com', suffix);
    expect(ok['Access-Control-Allow-Origin']).toBe('https://x.example.com');
    expect(ok['Vary']).toBe('Origin');
    const blocked = corsHeaders('https://evil.com', suffix);
    expect(blocked['Access-Control-Allow-Origin']).toBeUndefined();
  });
});

describe('rate limit helpers', () => {
  it('mesma janela → mesma chave; janela seguinte → chave diferente', () => {
    const a = windowKey('1.2.3.4', 960_000, 60); // 960s → bucket 16
    const b = windowKey('1.2.3.4', 1_000_000, 60); // 1000s → bucket 16 (mesma janela)
    const c = windowKey('1.2.3.4', 1_020_000, 60); // 1020s → bucket 17 (janela seguinte)
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it('isWithinLimit respeita o teto inclusivo', () => {
    expect(isWithinLimit(60, 60)).toBe(true);
    expect(isWithinLimit(61, 60)).toBe(false);
  });

  it('intEnv usa fallback para valores ausentes/sujos', () => {
    expect(intEnv(undefined, 60)).toBe(60);
    expect(intEnv('0', 60)).toBe(60);
    expect(intEnv('-5', 60)).toBe(60);
    expect(intEnv('100', 60)).toBe(100);
  });
});
