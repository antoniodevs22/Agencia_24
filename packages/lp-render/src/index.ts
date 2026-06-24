// API pública do @template/lp-render (ADR-0017). Outros pacotes/skills importam só daqui.
export * from './types';
export { SECTIONS, defaultContentDoc } from './sections';
export type { SectionSchema } from './sections';
export { themeToCss, cssToTheme } from './theme';
export { serializeContentDoc, deserializeLandingPage } from './serialize';
export {
  fieldShape,
  coerceFieldValue,
  applyEdit,
  reconcileSection,
  reconcileContentDoc,
  isSectionType,
  InvalidEditError,
} from './edit';
export type { FieldShape } from './edit';
export * from './lib/utm';
export * from './lib/consent';
export * from './lib/checkout';
export * from './lib/affiliate';
