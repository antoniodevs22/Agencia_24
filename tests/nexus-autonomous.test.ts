import { describe, expect, it } from 'vitest';
import {
  isScreenshotableUrl,
  buildReviewFrame,
  ALLOWED_SCREENSHOT_SUFFIX,
} from '../web/lib/nexus/review-frame';
import { deterministicOpinion, reviewOpinion } from '../web/lib/nexus/live-review';

// Live review do modo autônomo (Onda 9, SPEC-014 / ADR-0020). Pontos centrais: SSRF-guard na captura
// (só https + *.example.com) e opinião pura por injeção com fallback determinístico (fail-safe).

describe('isScreenshotableUrl — SSRF-guard', () => {
  it('aceita só https + host no sufixo permitido, sem credenciais', () => {
    expect(isScreenshotableUrl(`https://curso.example.com`)).toBe(true);
    expect(ALLOWED_SCREENSHOT_SUFFIX).toBe('.example.com');
  });

  it('rejeita http, host fora do sufixo, credenciais e lixo', () => {
    expect(isScreenshotableUrl('http://curso.example.com')).toBe(false); // não-https
    expect(isScreenshotableUrl('https://evil.com')).toBe(false); // fora do sufixo
    expect(isScreenshotableUrl('https://example.com.evil.com')).toBe(false); // sufixo falso
    expect(isScreenshotableUrl('https://user:pass@curso.example.com')).toBe(false); // credenciais
    expect(isScreenshotableUrl('not a url')).toBe(false);
    expect(isScreenshotableUrl(null)).toBe(false);
  });
});

describe('buildReviewFrame', () => {
  it('extrai só fatos da allowlist e inclui url capturável', () => {
    const frame = buildReviewFrame({
      targetKind: 'landing_publish',
      url: 'https://curso.example.com',
      result: { status: 'deployed', sections: 17, secret_token: 'NÃO-DEVE-VAZAR' },
    });
    expect(frame.url).toBe('https://curso.example.com');
    expect(frame.factsText).toContain('status: deployed');
    expect(frame.factsText).toContain('seções: 17');
    expect(frame.factsText).not.toContain('NÃO-DEVE-VAZAR'); // chave fora da allowlist
  });

  it('descarta url insegura (vira null)', () => {
    const frame = buildReviewFrame({ targetKind: 'landing_publish', url: 'http://evil.com', result: null });
    expect(frame.url).toBeNull();
    expect(frame.factsText).toBe('sem fatos estruturados');
  });
});

describe('reviewOpinion — pura por injeção', () => {
  const frame = { url: null, kind: 'landing_publish', factsText: 'status: deployed' };

  it('usa o resumo determinístico sem reviewer', async () => {
    expect(deterministicOpinion(frame)).toContain('landing_publish');
    expect(await reviewOpinion(frame)).toBe(deterministicOpinion(frame));
  });

  it('usa o reviewer injetado quando presente', async () => {
    const out = await reviewOpinion(frame, async () => 'Opinião do modelo.');
    expect(out).toBe('Opinião do modelo.');
  });

  it('cai no determinístico se o reviewer falhar (fail-safe)', async () => {
    const out = await reviewOpinion(frame, async () => {
      throw new Error('sem créditos');
    });
    expect(out).toBe(deterministicOpinion(frame));
  });
});
