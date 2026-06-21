---
name: lista-de-clientes
description: Lista os clientes cadastrados (tabela clients no Supabase) com slug, conta de anúncios, moeda e teto de orçamento diário. Use para descobrir quais clientes a agência opera.
allowed-tools: Bash, Read
---

# lista-de-clientes

Skill headless read-only. Lê os clientes do Supabase via REST (service_role) e resume para humano.

## Passos

1. Execute:

   ```bash
   node --env-file=.env.local scripts/list-catalog.mjs --kind clients
   ```

   (No runner Fly as envs já estão em `process.env`; ali, rode sem `--env-file`.)

2. Resuma a saída JSON numa tabela curta: **slug · nome · conta Meta · moeda · teto/dia (em reais)**.
   Converta `daily_budget_cap_cents` para moeda (÷100). Não invente clientes que não estejam no JSON.

Não escreve nada. Sem `AskUserQuestion` (headless-safe).
