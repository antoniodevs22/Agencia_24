// Modelo de conteúdo da landing page (ADR-0015: o conteúdo vive no Supabase, não em arquivos).
// O ContentDoc é a fonte editável; o serializer (serialize.ts) o transforma nos arquivos que o
// template static-export consome. Dinheiro em centavos (inteiro).

/** As 17 seções suportadas (ADR-0013 design system). A ordem aqui é a ordem canônica default. */
export const SECTION_TYPES = [
  'hero',
  'social_proof',
  'problem',
  'solution',
  'benefits',
  'features',
  'how_it_works',
  'testimonials',
  'offer',
  'bonus',
  'guarantee',
  'authority',
  'urgency',
  'faq',
  'lead_form',
  'cta',
  'footer',
] as const;

export type SectionType = (typeof SECTION_TYPES)[number];

/** Valor de campo de seção. Textos vão para messages/pt.json; o resto, para content-spec.json. */
export type FieldValue = string | number | boolean | string[];

export interface Section {
  type: SectionType;
  position: number;
  enabled: boolean;
  fields: Record<string, FieldValue>;
}

/** Tema visual → vira CSS custom properties em theme.css (ADR-0013). */
export interface Theme {
  colorPrimary: string;
  colorBackground: string;
  colorForeground: string;
  colorAccent: string;
  fontHeading: string;
  fontBody: string;
  radius: string;
}

/** Configurações não-visuais da página. */
export interface Settings {
  locale: string;
  currency: string;
  /** Preview nasce noindex=true; go-live (indexável) é manual (ADR-0012). */
  noindex: boolean;
  checkoutUrl: string | null;
  priceCents: number | null;
  trackingId: string | null;
}

/** Documento de conteúdo completo de uma landing page (SPEC §10). */
export interface ContentDoc {
  settings: Settings;
  theme: Theme;
  sections: Section[];
}

/** Saída do serializer: os três artefatos consumidos pelo template static-export. */
export interface SerializedLandingPage {
  /** messages/pt.json — i18n: chave "tipo.posicao.campo" → texto. */
  messages: Record<string, string>;
  /** content-spec.json — estrutura + configs não-textuais + referências às chaves de texto. */
  contentSpec: ContentSpec;
  /** theme.css — CSS custom properties. */
  themeCss: string;
}

export interface ContentSpecSection {
  type: SectionType;
  position: number;
  enabled: boolean;
  config: Record<string, FieldValue>;
  /** Mapeia campo de texto → chave (ou lista de chaves) em messages. */
  text: Record<string, string | string[]>;
}

export interface ContentSpec {
  settings: Settings;
  sections: ContentSpecSection[];
}
