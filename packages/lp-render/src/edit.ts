// Edição de conteúdo de landing page (Onda 9, SPEC-012). PURO e sem I/O → testável isoladamente e
// reusável no dashboard (validação por seção). Um "edit-path" é { type, field, value }: aplica UMA
// edição a UMA seção, validada contra o catálogo das 17 seções (SECTIONS). Texto livre nunca vira
// campo arbitrário — o field precisa pertencer ao schema da seção e o value precisa casar a FORMA.

import { SECTIONS } from './sections';
import { SECTION_TYPES } from './types';
import type { FieldValue, SectionType, Section, ContentDoc } from './types';

/** Forma de um campo dentro de uma seção. */
export type FieldShape = 'text' | 'list' | 'config';

export class InvalidEditError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidEditError';
  }
}

/** É um SectionType conhecido? (narrowing de string hostil). */
export function isSectionType(type: string): type is SectionType {
  return (SECTION_TYPES as readonly string[]).includes(type);
}

/**
 * Forma do campo `field` na seção `type`, ou null se o campo NÃO pertence à seção.
 * (Fronteira de validação: na dúvida, o caller rejeita.)
 */
export function fieldShape(type: SectionType, field: string): FieldShape | null {
  const schema = SECTIONS[type];
  if (schema.text.includes(field)) return 'text';
  if (schema.list.includes(field)) return 'list';
  if (schema.config.includes(field)) return 'config';
  return null;
}

function isStringArray(v: unknown): v is string[] {
  return Array.isArray(v) && v.every((x) => typeof x === 'string');
}

/**
 * Valida/coage `value` para a forma esperada do campo. Para `config`, o tipo esperado é inferido do
 * default da seção (string|number|boolean|string[]). Lança InvalidEditError em forma incompatível.
 */
export function coerceFieldValue(type: SectionType, field: string, value: unknown): FieldValue {
  const shape = fieldShape(type, field);
  if (!shape) throw new InvalidEditError(`campo desconhecido na seção ${type}: ${field}`);

  if (shape === 'text') {
    if (typeof value !== 'string') throw new InvalidEditError(`campo ${type}.${field} exige string`);
    return value;
  }
  if (shape === 'list') {
    if (!isStringArray(value)) throw new InvalidEditError(`campo ${type}.${field} exige string[]`);
    return value;
  }

  // config: casa o tipo do default.
  const def = SECTIONS[type].defaults[field];
  if (typeof def === 'number') {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      throw new InvalidEditError(`campo ${type}.${field} exige number`);
    }
    return value;
  }
  if (typeof def === 'boolean') {
    if (typeof value !== 'boolean') throw new InvalidEditError(`campo ${type}.${field} exige boolean`);
    return value;
  }
  if (isStringArray(def)) {
    if (!isStringArray(value)) throw new InvalidEditError(`campo ${type}.${field} exige string[]`);
    return value;
  }
  // default string (inclui '')
  if (typeof value !== 'string') throw new InvalidEditError(`campo ${type}.${field} exige string`);
  return value;
}

/**
 * Aplica um edit-path a um mapa de fields de seção. IMUTÁVEL: devolve um novo objeto, não muta o input.
 */
export function applyEdit(
  fields: Record<string, FieldValue>,
  type: SectionType,
  field: string,
  value: unknown,
): Record<string, FieldValue> {
  const coerced = coerceFieldValue(type, field, value);
  return { ...fields, [field]: coerced };
}

/**
 * Reconcilia os fields de uma seção contra o catálogo: descarta campos desconhecidos, completa
 * ausentes com o default e mantém os válidos. PURO. Garante que o que vai ao banco é sempre coerente.
 */
export function reconcileSection(type: SectionType, fields: Record<string, FieldValue>): Section['fields'] {
  const schema = SECTIONS[type];
  const allFields = [...schema.text, ...schema.list, ...schema.config];
  const out: Record<string, FieldValue> = {};
  for (const f of allFields) {
    const raw = Object.prototype.hasOwnProperty.call(fields, f) ? fields[f] : undefined;
    if (raw === undefined) {
      out[f] = schema.defaults[f] as FieldValue;
      continue;
    }
    try {
      out[f] = coerceFieldValue(type, f, raw);
    } catch {
      // valor de forma errada → cai no default (defensivo; nunca propaga lixo ao template).
      out[f] = schema.defaults[f] as FieldValue;
    }
  }
  return out;
}

/**
 * Reconcilia um ContentDoc inteiro: só seções de tipo conhecido, fields saneados, posição numérica.
 * Idempotente (rodar duas vezes dá o mesmo resultado). PURO.
 */
export function reconcileContentDoc(doc: ContentDoc): ContentDoc {
  const sections: Section[] = doc.sections
    .filter((s): s is Section => isSectionType(s.type))
    .map((s, i) => ({
      type: s.type,
      position: typeof s.position === 'number' ? s.position : i,
      enabled: typeof s.enabled === 'boolean' ? s.enabled : true,
      fields: reconcileSection(s.type, s.fields ?? {}),
    }));
  return { settings: doc.settings, theme: doc.theme, sections };
}
