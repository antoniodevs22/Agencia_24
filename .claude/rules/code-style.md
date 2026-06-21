# Regra — Estilo de código & qualidade

Vale em todas as ondas (SPEC §11).

## TypeScript

- **Estrito**: `strict` + `noUncheckedIndexedAccess` (ver `tsconfig.base.json`). Sem `any`
  injustificado (ESLint avisa); prefira tipos precisos e `unknown` + narrowing.
- Validação em fronteira com Zod; o resto do código confia nos tipos.
- `verbatimModuleSyntax`: use `import type` para imports de tipo.

## Organização

- **Separation of concerns** e dependências apontando pra dentro
  (`presentation → application → domain`; `infrastructure` implementa interfaces do domínio).
- Boundaries entre bounded contexts via interface pública — não importe internals de outro contexto.
- **Código e identificadores em inglês**; comentários explicam o *porquê*, não o *o quê*.
  (Docs de produto/specs podem ser em PT-BR.)

## Mudanças

- **Edits mínimos**: altere só o necessário; combine com o estilo do arquivo ao redor.
- **Commits atômicos**, Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`...).
  **Um commit por onda** como padrão.
- **Docs as Code**: spec por feature antes do código; ADR (Nygard) por decisão estrutural;
  estrutura Diátaxis em `docs/`.

## Formatação

- Prettier é a autoridade (`.prettierrc.json`); rode `npm run format`. ESLint cuida de correção,
  Prettier de layout (sem conflito — `eslint-config-prettier` desliga regras de estilo).
