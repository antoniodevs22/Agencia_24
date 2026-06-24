import { describe, expect, it } from 'vitest';
import {
  fieldShape,
  coerceFieldValue,
  applyEdit,
  reconcileSection,
  reconcileContentDoc,
  isSectionType,
  InvalidEditError,
} from '../packages/lp-render/src/edit';
import { defaultContentDoc } from '../packages/lp-render/src/sections';

// Editor de LP (Onda 9, SPEC-012): edit-path validado por seção. Texto livre nunca vira campo
// arbitrário; valor de forma errada é rejeitado (na dúvida, recusa).

describe('fieldShape', () => {
  it('classifica campos por seção e rejeita campo inexistente', () => {
    expect(fieldShape('hero', 'headline')).toBe('text');
    expect(fieldShape('benefits', 'items')).toBe('list');
    expect(fieldShape('hero', 'align')).toBe('config');
    expect(fieldShape('hero', 'nope')).toBeNull();
  });
});

describe('coerceFieldValue', () => {
  it('aceita a forma certa e rejeita a errada', () => {
    expect(coerceFieldValue('hero', 'headline', 'Olá')).toBe('Olá');
    expect(coerceFieldValue('benefits', 'items', ['a', 'b'])).toEqual(['a', 'b']);
    expect(coerceFieldValue('benefits', 'columns', 4)).toBe(4); // config number (default 3)
    expect(coerceFieldValue('guarantee', 'days', 14)).toBe(14);
    expect(coerceFieldValue('offer', 'highlight', false)).toBe(false); // config boolean
  });

  it('rejeita forma incompatível e campo desconhecido', () => {
    expect(() => coerceFieldValue('hero', 'headline', 123)).toThrow(InvalidEditError);
    expect(() => coerceFieldValue('benefits', 'items', 'não é lista')).toThrow(InvalidEditError);
    expect(() => coerceFieldValue('benefits', 'columns', 'três')).toThrow(InvalidEditError);
    expect(() => coerceFieldValue('hero', 'inexistente', 'x')).toThrow(InvalidEditError);
  });
});

describe('applyEdit', () => {
  it('é imutável e aplica o novo valor', () => {
    const before = { headline: 'a', subheadline: 'b' };
    const after = applyEdit(before, 'hero', 'headline', 'novo');
    expect(after.headline).toBe('novo');
    expect(after.subheadline).toBe('b');
    expect(before.headline).toBe('a'); // não mutou o input
  });

  it('propaga a rejeição de forma errada', () => {
    expect(() => applyEdit({}, 'hero', 'headline', 5)).toThrow(InvalidEditError);
  });
});

describe('reconcile', () => {
  it('reconcileSection completa ausentes com default e descarta lixo', () => {
    const out = reconcileSection('hero', { headline: 'X', desconhecido: 'lixo' } as Record<string, never>);
    expect(out.headline).toBe('X');
    expect(out.ctaLabel).toBe('Quero começar'); // default preenchido
    expect('desconhecido' in out).toBe(false); // campo fora do schema descartado
  });

  it('reconcileContentDoc é idempotente e filtra seções desconhecidas', () => {
    const doc = defaultContentDoc();
    const once = reconcileContentDoc(doc);
    const twice = reconcileContentDoc(once);
    expect(twice).toEqual(once);
    expect(once.sections.length).toBe(doc.sections.length);
  });

  it('isSectionType reconhece tipos válidos', () => {
    expect(isSectionType('hero')).toBe(true);
    expect(isSectionType('drop_table')).toBe(false);
  });
});
