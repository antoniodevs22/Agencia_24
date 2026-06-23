// Registro das 17 seções (ADR-0013). Para cada tipo: quais campos são texto (→ messages), quais
// são listas de texto (→ messages indexadas) e quais são config não-textual (→ content-spec), além
// de defaults usados pelo gerador e pelo template de amostra.
import { SECTION_TYPES } from './types';
import type { FieldValue, SectionType, Section, ContentDoc, Theme, Settings } from './types';

export interface SectionSchema {
  /** Campos de texto simples (string). */
  text: string[];
  /** Campos de lista de texto (string[]). */
  list: string[];
  /** Campos de configuração não-textual (string|number|boolean|string[]). */
  config: string[];
  defaults: Record<string, FieldValue>;
}

export const SECTIONS: Record<SectionType, SectionSchema> = {
  hero: {
    text: ['headline', 'subheadline', 'ctaLabel'],
    list: [],
    config: ['imageUrl', 'align'],
    defaults: { headline: '', subheadline: '', ctaLabel: 'Quero começar', imageUrl: '', align: 'center' },
  },
  social_proof: {
    text: ['title'],
    list: ['logos'],
    config: ['layout'],
    defaults: { title: 'Confiado por', logos: [], layout: 'row' },
  },
  problem: {
    text: ['headline', 'body'],
    list: ['painPoints'],
    config: [],
    defaults: { headline: '', body: '', painPoints: [] },
  },
  solution: {
    text: ['headline', 'body'],
    list: [],
    config: ['imageUrl'],
    defaults: { headline: '', body: '', imageUrl: '' },
  },
  benefits: {
    text: ['headline'],
    list: ['items'],
    config: ['columns'],
    defaults: { headline: 'Benefícios', items: [], columns: 3 },
  },
  features: {
    text: ['headline'],
    list: ['items'],
    config: [],
    defaults: { headline: 'Recursos', items: [] },
  },
  how_it_works: {
    text: ['headline'],
    list: ['steps'],
    config: [],
    defaults: { headline: 'Como funciona', steps: [] },
  },
  testimonials: {
    text: ['headline'],
    list: ['quotes', 'authors'],
    config: [],
    defaults: { headline: 'Depoimentos', quotes: [], authors: [] },
  },
  offer: {
    text: ['headline', 'priceLabel', 'ctaLabel'],
    list: ['includes'],
    config: ['highlight'],
    defaults: { headline: 'Oferta', priceLabel: '', ctaLabel: 'Comprar agora', includes: [], highlight: true },
  },
  bonus: {
    text: ['headline'],
    list: ['items'],
    config: [],
    defaults: { headline: 'Bônus', items: [] },
  },
  guarantee: {
    text: ['headline', 'body'],
    list: [],
    config: ['days'],
    defaults: { headline: 'Garantia', body: '', days: 7 },
  },
  authority: {
    text: ['headline', 'body'],
    list: [],
    config: ['imageUrl'],
    defaults: { headline: 'Quem somos', body: '', imageUrl: '' },
  },
  urgency: {
    text: ['headline'],
    list: [],
    config: ['deadlineIso', 'showCountdown'],
    defaults: { headline: 'Vagas limitadas', deadlineIso: '', showCountdown: true },
  },
  faq: {
    text: ['headline'],
    list: ['questions', 'answers'],
    config: [],
    defaults: { headline: 'Perguntas frequentes', questions: [], answers: [] },
  },
  lead_form: {
    text: ['headline', 'submitLabel'],
    list: ['fields'],
    config: ['webhookId'],
    defaults: { headline: 'Receba mais informações', submitLabel: 'Enviar', fields: ['name', 'email'], webhookId: '' },
  },
  cta: {
    text: ['headline', 'ctaLabel'],
    list: [],
    config: [],
    defaults: { headline: 'Pronto para começar?', ctaLabel: 'Quero agora' },
  },
  footer: {
    text: ['companyName', 'legal'],
    list: ['links'],
    config: [],
    defaults: { companyName: 'Acme', legal: '', links: [] },
  },
};

/** ContentDoc default com todas as 17 seções na ordem canônica (amostra/esqueleto). */
export function defaultContentDoc(overrides: Partial<Settings> = {}): ContentDoc {
  const theme: Theme = {
    colorPrimary: '#2563eb',
    colorBackground: '#0a0a0a',
    colorForeground: '#fafafa',
    colorAccent: '#22c55e',
    fontHeading: 'Inter, sans-serif',
    fontBody: 'Inter, sans-serif',
    radius: '0.5rem',
  };
  const settings: Settings = {
    locale: 'pt-BR',
    currency: 'BRL',
    noindex: true,
    checkoutUrl: null,
    priceCents: null,
    trackingId: null,
    ...overrides,
  };
  const sections: Section[] = SECTION_TYPES.map((type, i) => ({
    type,
    position: i,
    enabled: true,
    fields: { ...SECTIONS[type].defaults },
  }));
  return { settings, theme, sections };
}
