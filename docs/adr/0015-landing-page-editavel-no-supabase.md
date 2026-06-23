# ADR-0015 — Conteúdo da landing page editável no Supabase (ContentDoc no banco)

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 8

## Contexto

O conteúdo de uma landing page muda mais que sua estrutura de código: o operador (e o Nexus, Onda 9)
edita textos, preços e seções sem rebuild manual. Precisamos de uma fonte da verdade **editável,
versionável e consultável**, separada do template de render.

## Decisão

**O conteúdo vive no Supabase, não em arquivos.** O `ContentDoc` (`{ settings, theme, sections[] }`)
é persistido em:

- **`landing_pages`**: `settings` (jsonb), `theme` (jsonb), preço/checkout, `noindex`, `status`,
  `draft_status`, `subdomain`/`fqdn`/`url`.
- **`landing_page_sections`**: uma linha por seção (`type`, `position`, `enabled`, `fields` jsonb),
  única por `(landing_page_id, type)`.

O publish **serializa do banco** (não de arquivos soltos) para `content-spec.json` + `messages/pt.json`
+ `theme.css`, que o template static-export consome (ADR-0012/0017). A criação grava o rascunho
(`noindex=true`) e **enfileira** `landing_publish`; a edição (Onda 9) faz `UPDATE` por seção.

## Consequências

- **Mais fácil:** editar é `UPDATE` numa linha; o dashboard lê/edita server-side; histórico e
  reconciliação ficam no banco; o build é determinístico a partir do estado salvo.
- **Mais difícil:** há um passo de serialização banco→arquivos antes do build (feito por `tsx` +
  `@template/lp-render`); duas representações (DB e arquivos) a manter em sincronia — o serializer é
  o único ponto de tradução.
- **Risco:** divergência entre `landing_pages.settings/theme` e as seções. Mitigação: o serializer é
  a fonte única da tradução e o round-trip do `@template/lp-render` é testado.

## Alternativas consideradas

- **Conteúdo em arquivos no repo (MDX/JSON versionado por LP):** acopla edição a commit/deploy do
  runner; ruim para edição ao vivo pelo operador/Nexus.
- **CMS headless externo (Sanity/Contentful):** mais um serviço/segredo; o Supabase já é a fonte da
  verdade do sistema (SPEC §1).
