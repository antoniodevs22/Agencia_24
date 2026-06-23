---
name: daily-summary-cliente-exemplo
description: Gera o resumo diário do cliente-exemplo para o dashboard — agrega as análises do dia (todas as campanhas) em daily_summaries, com notificação Telegram opcional (fallback log-only). Use uma vez por dia, após a análise de funil.
---

# daily-summary-cliente-exemplo

Skill headless que consolida as **análises do dia** do `cliente-exemplo` (todas as campanhas) em uma
linha de `daily_summaries` para o dashboard, e opcionalmente notifica o operador no Telegram. Sem
`AskUserQuestion` (roda com `--dangerously-skip-permissions`).

## Ferramentas necessárias

- `Read` / `Bash`. **Read-only** no banco (lê `analyses` do dia); não toca na Meta. Telegram é
  opcional — sem `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` a skill segue em **log-only**.

## Invariantes (não negociáveis)

- **1 linha por `(client_id, summary_date)`** — re-rodar no mesmo dia faz **upsert** (idempotente).
- **Agrega TODAS as campanhas do dia** (ADR-0024): conta vereditos, objetivos e o que pede atenção.
- **Telegram best-effort:** qualquer falha de envio **não** derruba a skill (fallback log-only).
- **Nunca PII** no resumo/manifest — só métricas agregadas e contagens.
- Persistência **via REST** (`scripts/persist-daily-summary.mjs`), nunca via MCP do Supabase.

## Fluxo

1. **(Opcional) Narrativa.** Releia, se quiser, as análises do dia para compor um `summary` curto em
   PT-BR (1–2 frases). O script já calcula o `structured` determinístico; o `summary` é só a prosa.

2. **Persistir + notificar.** Rode (o script busca as análises do dia, agrega e faz upsert):

   ```bash
   echo '{"client_slug":"cliente-exemplo"}' \
     | node --env-file=.env.local scripts/persist-daily-summary.mjs
   ```

   Para fixar a narrativa/data:

   ```bash
   echo '{"client_slug":"cliente-exemplo","summary_date":"2026-06-22","summary":"Dia saudável: 2 campanhas healthy, 1 em watch."}' \
     | node --env-file=.env.local scripts/persist-daily-summary.mjs
   ```

   O script faz upsert em `daily_summaries`, tenta o Telegram (fallback log-only), grava
   `operation_logs` e o manifest.

## Saída

Reporte: `daily_summary_id`, `summary_date`, nº de análises agregadas, se o Telegram foi enviado
(`telegram_sent`) e o caminho do manifest.
