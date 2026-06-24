# Threat model (STRIDE) — Editor de landing page (Onda 9)

- **Superfície:** `POST /api/landing/edit` e `POST /api/landing/publish` (Hono, dashboard Vercel),
  atrás do gate de sessão (middleware). Ver SPEC-012 / ADR-0015.
- **Ativos:** `landing_page_sections`, `landing_pages`, fila `agent_jobs`, `SUPABASE_SECRET_KEY`.
- **Confiança:** o body é **hostil** mesmo autenticado; o conteúdo editado é copy (dado), nunca código.

## S — Spoofing

- **Ameaça:** terceiro não-autenticado editando uma página.
- **Mitigação:** ambas as rotas exigem **sessão válida** (middleware JWT, Onda 6). Sem cookie → redirect/401.

## T — Tampering

- **Ameaça:** payload com `field` arbitrário, `value` de forma errada, ou seção inexistente.
- **Mitigação:** Zod no body + **validação por seção** contra `SECTIONS[type]` do `@template/lp-render`:
  `field` precisa pertencer a `text ∪ list ∪ config`; `value` precisa casar a **forma** (string / string[]
  / tipo do default). Fora disso → 400, **sem tocar o banco**. `update()` exige filtro
  `(landing_page_id, type)` — nunca UPDATE sem WHERE. *(testado: campo/forma inválidos rejeitados)*

## R — Repudiation

- **Ameaça:** edições sem rastro.
- **Mitigação:** `updated_at`/`version` movidos pelo trigger em cada PATCH; publish gera `agent_job`
  auditável. (Operation log fino da edição é ponto de extensão.)

## I — Information disclosure

- **Ameaça:** vazar `SUPABASE_SECRET_KEY` ou dados de outras contas para o browser.
- **Mitigação:** leitura/escrita **só server-side** via `service_role` (`server-only`); o browser recebe
  apenas a seção editada. Sem PII no editor (é copy de página).

## D — Denial of service

- **Ameaça:** flood de edições/publishes.
- **Mitigação:** publish é **idempotente** (índice único parcial `(landing_page_id, kind)`) — segundo
  publish ativo = 409, não duplica job pesado. Edição é um PATCH barato. Rate limit do dashboard
  (Upstash) cobre a superfície de auth; estender às rotas de edição é ponto de extensão.

## E — Elevation of privilege

- **Ameaça:** edição virar execução (deploy/Meta) direto do request.
- **Mitigação:** edição **só** muta rascunho (`landing_page_sections`); qualquer trabalho pesado
  (publish) é **enfileirado** e roda no runner — o dashboard nunca executa skill. Texto livre nunca vira
  nome de skill/campo (allowlist + forma por seção).
