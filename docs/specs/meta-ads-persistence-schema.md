# SPEC — Camada de persistência (Supabase Postgres)

- **Status:** Implementado
- **Onda:** 1
- **ADRs relacionados:** ADR-0002, ADR-0003, ADR-0009, ADR-0016

## Objetivo

Materializar **todo** o modelo de dados da SPEC-000 §6 como **migrations versionadas** do Supabase:
o banco é a **única fonte da verdade** e o **único canal** entre os três planos decoplados
(dashboard, runner, Postgres). Ao fim da onda, `supabase db reset` aplica o schema inteiro limpo,
com RLS deny-by-default, claim atômico de jobs e o seed do `cliente-exemplo`.

## Escopo

**Dentro:**
- Tabelas por domínio (§6): conta, hierarquia Meta, criativo, analytics, landing pages, fila &
  autônomo, auditoria & dashboard.
- Enums/checks, FKs com `on delete` corretos, índices (inclusive os **únicos parciais** de
  `agent_jobs`), trigger `set_updated_at()`.
- RLS **habilitado e deny-by-default** em todas as tabelas (sem policies; só `service_role` acessa).
- RPCs `claim_agent_job` / `claim_autonomous_watch` (SECURITY DEFINER, `FOR UPDATE SKIP LOCKED`,
  EXECUTE revogado de anon/authenticated).
- Storage buckets: `creatives` (priv), `nexus-review` (priv), `landing-assets` (pub),
  `ad-ingest` (pub).
- Seed de uma linha em `clients` para `cliente-exemplo`.

**Fora:**
- Qualquer skill, runner ou dashboard (Ondas 2+). Aqui só o schema.
- Policies de RLS por usuário (não há multi-tenant de browser; o acesso é só server-side via
  `service_role`).

## Contratos

### Convenções transversais
- **Dinheiro** sempre em **inteiro de centavos** (`*_cents bigint`/`integer`, `check >= 0`).
- **IDs externos da Meta** em `text` (não numéricos — podem estourar `bigint` e vêm como string).
- Todo upsert guarda o payload cru em `raw_spec jsonb` (rastreabilidade/idempotência).
- `set_updated_at()` em **toda** tabela com `updated_at`.
- Tabelas **append-only** (logs/eventos) não têm `updated_at` e nunca sofrem UPDATE.
- PK `uuid default gen_random_uuid()` salvo onde um identificador natural é mais útil.

### Tabelas (resumo — DDL exato nas migrations)
Conta `clients` → hierarquia `campaigns → ad_sets → ads → creatives` (+ `generated_images`);
analytics `analyses → metric_snapshots`/`analysis_findings`/`funnel_events`; landing
`products → landing_pages → landing_page_sections`; fila `agent_jobs`/`autonomous_watches`/
`nexus_narrations`; auditoria `operation_logs`/`agent_events`/`daily_summaries`/`lp_events`.

### RPCs (contrato de concorrência)
- `claim_agent_job(worker text) returns agent_jobs` — seleciona 1 job `pending` mais antigo com
  `FOR UPDATE SKIP LOCKED`, marca `claimed` (worker, claimed_at), retorna a linha (ou nada).
- `claim_autonomous_watch(worker text) returns autonomous_watches` — análogo para watches ativos.
- Ambas `SECURITY DEFINER`, `search_path` fixado, **EXECUTE revogado** de `anon`/`authenticated`
  (só `service_role`).

## Comportamento

- **Idempotência da fila:** **índices únicos parciais** garantem **≤1 job ativo** (status em
  pending/claimed/running) por `(client_id, kind)` e por `(landing_page_id, kind)` — uma segunda
  tentativa de enfileirar o mesmo trabalho falha por violação de unicidade, não duplica gasto.
- **Concorrência:** múltiplos workers podem chamar `claim_agent_job` em paralelo; `SKIP LOCKED`
  garante que cada job vai para um único worker, sem espera.
- **Append-only:** logs/eventos só recebem INSERT.

## Segurança

- **RLS deny-by-default** em todas as tabelas: `enable row level security` **sem** nenhuma policy
  ⇒ `anon`/`authenticated` não leem nem escrevem; só `service_role` (que ignora RLS) acessa.
- Leituras do dashboard são **server-side** via `SUPABASE_SECRET_KEY`; o browser nunca fala com o
  banco. Skills headless persistem via **REST + `SUPABASE_SECRET_KEY`** (nunca via MCP).
- **Least privilege:** EXECUTE das RPCs de claim revogado de anon/authenticated.
- **Sem PII** em `lp_events` (só flags `has_email`/`has_phone`, utm_*, country, value).
- O bucket `ad-ingest` é **público de propósito** (a Meta busca a imagem do criativo por URL
  pública) — ver ADR-0003; nada sensível entra nele.

## Critérios de aceite

- `supabase db reset` aplica todas as migrations **limpo** (sem erro).
- `select` em cada tabela funciona como `service_role` e **falha** como `anon`.
- `claim_agent_job` claima de forma **atômica** (dois claims concorrentes não pegam o mesmo job).
- Índice único parcial impede 2º job ativo do mesmo `(client_id, kind)`.
- Seed `cliente-exemplo` presente em `clients`.
