# SPEC-012 — Editor de landing page no dashboard

- **Onda:** 9
- **Status:** Implementado
- **Relacionados:** ADR-0013 (design system / 17 seções), ADR-0015 (conteúdo editável no Supabase),
  ADR-0017 (`@template/lp-render`), ADR-0012 (publish no Cloudflare Pages).

## Objetivo

Permitir que o operador humano **edite o conteúdo** de uma landing page pelo dashboard, com edições
de **rascunho síncronas** (gravam direto em `landing_page_sections`) e **publicação** como job pesado
enfileirado (`landing_publish`). A edição é validada **por seção** contra o catálogo das 17 seções do
`@template/lp-render`, e o caminho de escrita é o mesmo de todo o dashboard: server-side via
`service_role` (a RLS é deny-by-default; o browser nunca fala com o banco).

## Contratos

1. **Edição = rascunho síncrono.** Editar um campo aplica um **edit-path** `{type, field, value}` a
   uma única seção e faz `PATCH landing_page_sections` por `(landing_page_id, type)`. Não toca a Meta
   nem o Cloudflare. A página volta para `draft_status = 'editing'`.
2. **Validação por seção (fronteira).** Toda edição passa por Zod + pelo **schema da seção**
   (`SECTIONS[type]` em `@template/lp-render`): o `field` precisa pertencer a `text ∪ list ∪ config`
   da seção, e o `value` precisa casar a **forma** do campo (string para `text`, `string[]` para
   `list`, e o tipo do default para `config`). Campo/forma inválidos → **rejeita** (na dúvida, recusa).
3. **`reconcile` (idempotência defensiva).** Antes de persistir um ContentDoc inteiro (ex.: reordenar
   seções), `reconcile` reconcilia o doc contra o catálogo: descarta campos desconhecidos, completa
   campos ausentes com os defaults e coage tipos óbvios. É **puro** e testável.
4. **Publicação = job enfileirado.** Publicar **não** roda no request: enfileira `landing_publish`
   (dedup pelo índice único parcial `(landing_page_id, kind)`); o runner serializa do banco e faz o
   deploy (Onda 8). O editor só muda `draft_status`/estado de rascunho.
5. **Sem PII.** O editor não coleta nem loga dados pessoais; o conteúdo é copy da página.

## Componentes

### Núcleo puro — `@template/lp-render` (`src/edit.ts`)
- `fieldShape(type, field)` → `'text' | 'list' | 'config' | null` (null = campo não pertence à seção).
- `coerceFieldValue(shape, value)` → `FieldValue` validado, ou lança em forma incompatível.
- `applyEdit(sectionFields, type, field, value)` → novos `fields` (imutável; não muta o input).
- `reconcileSection(type, fields)` / `reconcileContentDoc(doc)` → doc saneado contra o catálogo.
Tudo **sem I/O** → testável isoladamente (round-trip e rejeição de campo/forma inválidos).

### Dashboard — server-side
- `web/lib/supabase.ts`: novo helper `update(table, filters, patch)` (PATCH PostgREST, exige ≥1
  filtro — nunca UPDATE sem WHERE), espelhando o `updateRows` headless.
- `web/lib/services/landing.ts`: `getLandingPageById`, `listSections(landingPageId)`,
  `updateSectionFields(landingPageId, type, fields)`, `markDraftStatus(...)`.
- `web/lib/api/landing-pages.ts`: validação Zod do payload de edição + resolução do edit-path via
  `@template/lp-render` (camada de aplicação, sem React).

### API (Hono, protegida por sessão)
- `POST /api/landing/edit` — body `{ landing_page_id, type, field, value }`; valida → aplica edit-path
  → `PATCH` da seção → devolve a seção atualizada. Ordem: **autenticação → validação → lógica**.
- `POST /api/landing/publish` — body `{ landing_page_id }`; enfileira `landing_publish` (idempotente).

### UI — `web/components/landing/`
- `LandingEditor` (client) renderiza as seções da página; cada campo de texto/lista vira um input;
  `onBlur`/submit chama `POST /api/landing/edit` e reflete a seção devolvida. `PublishButton` chama
  `/api/landing/publish`. Página: `web/app/(dashboard)/landing-pages/[id]/page.tsx`.

## Critérios de aceite

- Editar um campo no dashboard atualiza a linha correspondente em `landing_page_sections`
  (valor novo + `version`/`updated_at` mexidos pelo trigger).
- Campo inexistente na seção ou valor de forma errada é **rejeitado** (400) sem tocar o banco.
- Publicar enfileira **um** `landing_publish` (segundo clique com job ativo = dedup/409).

## Segurança

Ver `docs/security/threats/landing-page-editor.md` (STRIDE). Pontos-chave: edição só com sessão;
charset/forma validados por seção (texto livre nunca vira campo arbitrário); escrita só server-side
via `service_role`; publish é idempotente; sem PII.
