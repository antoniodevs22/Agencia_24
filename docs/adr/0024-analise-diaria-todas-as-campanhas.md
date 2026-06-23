# ADR-0024 — Análise diária read-only de todas as campanhas + resumo agregado

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 4

## Contexto

O operador precisa de um pulso diário de cada cliente sem abrir campanha por campanha. A análise não
pode, sob nenhuma hipótese, **mudar** a conta Meta (princípio: na dúvida, aborta; ativação é a Onda
5, com gates próprios). E a comunicação entre planos é só via banco — a skill grava, o dashboard lê.

## Decisão

**Duas skills headless por cron** (runner Fly, `crontab`):

1. **`funnel-analytics-<cliente>-campaign`** (08:00) — lê a Meta **read-only** via MCP
   `mcp-meta-ads` (apenas `insights`/`get_*`; **nenhuma** tool de escrita nas `allowed-tools`),
   monta snapshots + funil (ADR-0025) + findings cruzando ≥2 métricas, e persiste **via REST**
   (`scripts/persist-analysis.mjs`) — 1 `analyses` por campanha analisada.
2. **`daily-summary-<cliente>`** (08:30) — agrega **todas as análises do dia** do cliente em **uma
   linha** de `daily_summaries` (`upsert` por `(client_id, summary_date)` → idempotente). O agregado
   `structured` é **determinístico** (`scripts/lib/daily-summary.mjs`: contagem de vereditos,
   objetivos, "precisa de atenção"); a prosa (`summary`) é opcional, escrita pela skill.

**Telegram é opcional com fallback log-only:** sem `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` (ou em
falha de envio) a skill segue e registra em log — notificação nunca derruba a análise.

## Consequências

- **Mais fácil:** o dashboard lê 1 linha por dia/cliente; a separação analyze→summarize permite
  re-rodar o resumo sem reanalisar a Meta.
- **Mais difícil:** duas skills + dois crons para orquestrar; o resumo depende de a análise ter
  rodado antes (ordem garantida pelos horários 08:00 < 08:30).
- **Segurança:** read-only verificável pela ausência de tools de escrita; persistência via
  `service_role` REST (nunca MCP no headless); **sem PII** em resumos/manifests.

## Alternativas consideradas

- **Uma skill única (analisa + resume):** acopla extração e agregação; re-rodar o resumo exigiria
  reconsultar a Meta. Rejeitada.
- **Push direto ao dashboard (webhook):** viola "comunicação só via banco" (CLAUDE.md). Rejeitada.
- **Notificação obrigatória:** tornaria a análise refém de um canal externo. Rejeitada em favor do
  best-effort log-only.
