import type { Theme } from './types';

// Tema → CSS custom properties (ADR-0013). O template static-export inclui este theme.css e usa as
// variáveis nas seções. Mantém um único ponto de verdade visual, editável no banco.

const VAR_MAP: Array<[keyof Theme, string]> = [
  ['colorPrimary', '--lp-color-primary'],
  ['colorBackground', '--lp-color-bg'],
  ['colorForeground', '--lp-color-fg'],
  ['colorAccent', '--lp-color-accent'],
  ['fontHeading', '--lp-font-heading'],
  ['fontBody', '--lp-font-body'],
  ['radius', '--lp-radius'],
];

export function themeToCss(theme: Theme): string {
  const lines = VAR_MAP.map(([key, cssVar]) => `  ${cssVar}: ${theme[key]};`);
  return `:root {\n${lines.join('\n')}\n}\n`;
}

/** Reconstrói o Theme a partir do CSS (round-trip; tolera espaços). */
export function cssToTheme(css: string): Theme {
  const get = (cssVar: string): string => {
    const m = css.match(new RegExp(`${cssVar}:\\s*([^;]+);`));
    return m && m[1] ? m[1].trim() : '';
  };
  const entries = VAR_MAP.map(([key, cssVar]) => [key, get(cssVar)] as const);
  return Object.fromEntries(entries) as unknown as Theme;
}
