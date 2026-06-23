// Tipos e helpers para ler os artefatos gerados pelo serializer do @template/lp-render. O template
// NÃO depende do pacote em runtime: lê os arquivos content/* (formato estável). Mantém o build
// isolado (clona o template, preenche content/*, builda).
import specJson from '../content/content-spec.json';
import messagesJson from '../content/messages/pt.json';

export interface SpecSection {
  type: string;
  position: number;
  enabled: boolean;
  config: Record<string, unknown>;
  text: Record<string, string | string[]>;
}

export interface Settings {
  locale: string;
  currency: string;
  noindex: boolean;
  checkoutUrl: string | null;
  priceCents: number | null;
  trackingId: string | null;
}

export interface ContentSpec {
  settings: Settings;
  sections: SpecSection[];
}

export const contentSpec = specJson as unknown as ContentSpec;
export const messages = messagesJson as unknown as Record<string, string>;

/** Seções habilitadas, em ordem de posição. */
export function orderedSections(): SpecSection[] {
  return [...contentSpec.sections]
    .filter((s) => s.enabled)
    .sort((a, b) => a.position - b.position);
}

/** Resolve um campo de texto (chave simples) em messages. */
export function text(ref: string | string[] | undefined): string {
  if (typeof ref !== 'string') return '';
  return messages[ref] ?? '';
}

/** Resolve um campo de lista de texto em messages. */
export function list(ref: string | string[] | undefined): string[] {
  if (!Array.isArray(ref)) return [];
  return ref.map((k) => messages[k] ?? '');
}
