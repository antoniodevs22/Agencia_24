// Serializer ContentDoc → { messages/pt.json, content-spec.json, theme.css } e o inverso
// (deserialize), garantindo round-trip lossless (testado em test/serialize.test.ts). ADR-0017.
import { SECTIONS } from './sections';
import { themeToCss, cssToTheme } from './theme';
import type {
  ContentDoc,
  ContentSpec,
  ContentSpecSection,
  FieldValue,
  Section,
  SerializedLandingPage,
} from './types';

function msgKey(type: string, position: number, field: string, index?: number): string {
  const base = `${type}.${position}.${field}`;
  return index === undefined ? base : `${base}.${index}`;
}

function asString(v: FieldValue | undefined): string {
  return typeof v === 'string' ? v : v == null ? '' : String(v);
}

/** ContentDoc → artefatos consumidos pelo template static-export. */
export function serializeContentDoc(doc: ContentDoc): SerializedLandingPage {
  const messages: Record<string, string> = {};
  const sections: ContentSpecSection[] = [];

  for (const section of doc.sections) {
    const schema = SECTIONS[section.type];
    const config: Record<string, FieldValue> = {};
    const text: Record<string, string | string[]> = {};

    for (const field of schema.config) {
      if (field in section.fields) config[field] = section.fields[field] as FieldValue;
    }
    for (const field of schema.text) {
      if (field in section.fields) {
        const key = msgKey(section.type, section.position, field);
        messages[key] = asString(section.fields[field]);
        text[field] = key;
      }
    }
    for (const field of schema.list) {
      if (field in section.fields) {
        const raw = section.fields[field];
        const arr = Array.isArray(raw) ? raw : [];
        const keys = arr.map((item, i) => {
          const key = msgKey(section.type, section.position, field, i);
          messages[key] = asString(item);
          return key;
        });
        text[field] = keys;
      }
    }

    sections.push({
      type: section.type,
      position: section.position,
      enabled: section.enabled,
      config,
      text,
    });
  }

  const contentSpec: ContentSpec = { settings: doc.settings, sections };
  return { messages, contentSpec, themeCss: themeToCss(doc.theme) };
}

/** Inverso: artefatos → ContentDoc (resolve as chaves de texto de volta para os valores). */
export function deserializeLandingPage(serialized: SerializedLandingPage): ContentDoc {
  const { messages, contentSpec, themeCss } = serialized;
  const sections: Section[] = contentSpec.sections.map((spec) => {
    const fields: Record<string, FieldValue> = { ...spec.config };
    for (const [field, ref] of Object.entries(spec.text)) {
      if (Array.isArray(ref)) {
        fields[field] = ref.map((k) => messages[k] ?? '');
      } else {
        fields[field] = messages[ref] ?? '';
      }
    }
    return { type: spec.type, position: spec.position, enabled: spec.enabled, fields };
  });
  return { settings: contentSpec.settings, theme: cssToTheme(themeCss), sections };
}
