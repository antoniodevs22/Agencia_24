import { describe, it, expect } from 'vitest';
import {
  defaultContentDoc,
  serializeContentDoc,
  deserializeLandingPage,
  buildCheckoutUrl,
  appendUtm,
  parseUtmParams,
  readConsent,
  writeConsent,
  SECTION_TYPES,
} from '../src/index';
import type { ContentDoc } from '../src/index';

function sampleDoc(): ContentDoc {
  const doc = defaultContentDoc({ checkoutUrl: 'https://pay.example.com/c/abc', priceCents: 19700 });
  // Preenche texto e listas para exercitar os dois caminhos do serializer.
  const hero = doc.sections.find((s) => s.type === 'hero')!;
  hero.fields['headline'] = 'Transforme seu negócio';
  hero.fields['subheadline'] = 'O método que já ajudou centenas de alunos.';
  const benefits = doc.sections.find((s) => s.type === 'benefits')!;
  benefits.fields['items'] = ['Mais clientes', 'Menos esforço', 'Resultados em 30 dias'];
  const faq = doc.sections.find((s) => s.type === 'faq')!;
  faq.fields['questions'] = ['Funciona pra mim?', 'Tem garantia?'];
  faq.fields['answers'] = ['Sim, para qualquer nicho.', 'Sim, 7 dias.'];
  return doc;
}

describe('serializeContentDoc / deserializeLandingPage', () => {
  it('faz round-trip lossless através dos arquivos (JSON)', () => {
    const doc = sampleDoc();
    const serialized = serializeContentDoc(doc);
    // Mimetiza a ida/volta pelos arquivos messages/content-spec/theme.
    const throughFiles = JSON.parse(JSON.stringify({ ...serialized }));
    throughFiles.themeCss = serialized.themeCss;
    const back = deserializeLandingPage(throughFiles);
    expect(back).toEqual(doc);
  });

  it('gera as 17 seções por default na ordem canônica', () => {
    const doc = defaultContentDoc();
    expect(doc.sections).toHaveLength(17);
    expect(doc.sections.map((s) => s.type)).toEqual([...SECTION_TYPES]);
  });

  it('coloca textos em messages e configs em content-spec', () => {
    const { messages, contentSpec } = serializeContentDoc(sampleDoc());
    expect(messages['hero.0.headline']).toBe('Transforme seu negócio');
    expect(messages['benefits.4.items.0']).toBe('Mais clientes');
    const offer = contentSpec.sections.find((s) => s.type === 'offer')!;
    expect(offer.config['highlight']).toBe(true);
  });

  it('theme.css contém as custom properties', () => {
    const { themeCss } = serializeContentDoc(defaultContentDoc());
    expect(themeCss).toContain('--lp-color-primary:');
    expect(themeCss).toContain('--lp-radius:');
  });
});

describe('libs de checkout/utm/consent', () => {
  it('propaga UTMs e afiliado no checkout', () => {
    const url = buildCheckoutUrl('https://pay.example.com/c/abc', {
      utm: { utm_source: 'fb', utm_campaign: 'launch' },
      affiliateId: 'aff123',
    });
    expect(url).toContain('utm_source=fb');
    expect(url).toContain('utm_campaign=launch');
    expect(url).toContain('aff=aff123');
  });

  it('parseUtmParams ignora chaves fora da allowlist', () => {
    const utm = parseUtmParams('?utm_source=ig&foo=bar&utm_medium=cpc');
    expect(utm).toEqual({ utm_source: 'ig', utm_medium: 'cpc' });
  });

  it('appendUtm não sobrescreve UTM já presente', () => {
    const url = appendUtm('https://x.example.com/?utm_source=existing', { utm_source: 'new' });
    expect(url).toContain('utm_source=existing');
    expect(url).not.toContain('utm_source=new');
  });

  it('consent round-trip', () => {
    const cookie = writeConsent('granted');
    expect(readConsent(cookie)).toBe('granted');
    expect(readConsent('')).toBe('unset');
  });
});
