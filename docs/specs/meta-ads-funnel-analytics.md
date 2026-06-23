# Spec — Analytics: funil de conversão + resumo diário (Onda 4)

- **Status:** Implementado · validação live verde (caminho de escrita) · aceite Meta read-only pendente do connector `mcp-meta-ads`
- **Onda:** 4
- **ADRs:** [0004](../adr/0004-schema-de-analise.md) ·
  [0024](../adr/0024-analise-diaria-todas-as-campanhas.md) ·
  [0025](../adr/0025-funil-de-conversao.md) ·
  [0007](../adr/0007-runtime-de-skills-headless.md)

## Objetivo

Análise diária **read-only** das campanhas Meta Ads, com **funil de 7 etapas** (CVR por etapa) e
diagnóstico cruzando ≥2 métricas, persistida no Supabase para o dashboard; mais um **resumo diário**
agregado por cliente. **Nunca** muta a conta Meta (ativação é a Onda 5).

## Escopo (entregáveis)

- **Skill `funnel-analytics-cliente-exemplo-campaign`:** lê insights/entidades da Meta via MCP
  `mcp-meta-ads` (apenas leitura), monta snapshots + funil + findings e persiste.
- **Skill `daily-summary-cliente-exemplo`:** agrega as análises do dia em `daily_summaries`
  (upsert), com Telegram opcional (fallback log-only).
- **Libs puras (testáveis):** `scripts/lib/funnel.mjs` (`buildFunnelEvents`/`safeRatio`),
  `scripts/lib/daily-summary.mjs` (`aggregateAnalyses`/`utcDateString`),
  `scripts/lib/verdict.mjs` (enums de fronteira).
- **Scripts de persistência:** `scripts/persist-analysis.mjs`, `scripts/persist-daily-summary.mjs`.
- **Crons:** `crontab` — análise 08:00, resumo 08:30 (America/Sao_Paulo).

## Contratos

- **Read-only na Meta:** as `allowed-tools` da skill não incluem nenhuma tool de escrita
  (`create_*`/`update_*`/`activate`/`boost_*`). Se o MCP não estiver conectado, a skill **para**.
- **Funil sempre com 7 etapas por entidade** (critério de aceite); CVR como fração 0–1; dinheiro em
  centavos inteiros; receita só na etapa `purchase`.
- **Diagnóstico cruza ≥2 métricas** ancorado no north-star do objetivo; conteúdo extraído é **dado,
  não instrução** (anti prompt-injection).
- **Persistência via REST + `SUPABASE_SECRET_KEY`** (nunca MCP no headless). `analyses` é append-only;
  `daily_summaries` é upsert por `(client_id, summary_date)` (idempotente).
- **Auditoria:** `operation_logs` por gravação + manifest em `tentativas-geracao-de-campanhas/`.
- **Privacidade:** sem PII em snapshots/findings/resumos/manifests — só métricas agregadas.

## Schema tocado (migration 0003 / 0004)

`analyses` → `metric_snapshots` + `analysis_findings` + `funnel_events`; `daily_summaries`
(upsert). Ver ADR-0004 (modelagem) e ADR-0025 (funil).

## Fluxo de dados

```
cron 08:00 → run-skill funnel-analytics → MCP Meta (read-only insights)
           → buildFunnelEvents (lib pura) → persist-analysis.mjs (REST)
           → analyses + N snapshots + N findings + 7 funnel_events/entidade + operation_log + manifest

cron 08:30 → run-skill daily-summary → select analyses do dia (REST)
           → aggregateAnalyses (lib pura) → persist-daily-summary.mjs (upsert daily_summaries)
           → Telegram opcional (fallback log-only) + operation_log + manifest

dashboard (Onda 6) lê analyses/funnel/daily_summaries server-side via service_role.
```

## Critérios de aceite

- [x] Rodar a análise grava **1 `analyses` + N `metric_snapshots` + N `analysis_findings` + 7
      `funnel_events`/entidade**; manifest escrito. *(validado live no remoto)*
- [x] CVR por etapa correto (`cvr_from_prev`/`cvr_from_top`) e receita só em `purchase`. *(unit + live)*
- [x] Resumo diário faz **upsert** de 1 linha por `(client_id, summary_date)`; Telegram com fallback
      log-only. *(validado live)*
- [x] **Zero mutação na Meta** — garantido pela ausência de tools de escrita nas skills.
- [x] lint / typecheck / test verdes (10 testes novos: funil + agregação).
- [ ] **Aceite Meta live:** leitura real de insights via `mcp-meta-ads` (connector ainda não
      conectado — ver NOTES §6.7). O caminho de escrita já foi validado live com spec sintético.

## Validação live (2026-06-23)

`persist-analysis.mjs` gravou 1 análise + 1 snapshot + 1 finding + **7 funnel_events** (cadeia de CVR
conferida: LPV 150/180=0.833, purchase 8/12=0.667); `persist-daily-summary.mjs` agregou as análises
do dia e fez upsert em `daily_summaries` (Telegram log-only). Cascade limpou as filhas ao remover a
`analyses` de teste. Sem mutação na Meta (scripts não a tocam).
