# ADR-0001 — Runner headless no Fly.io com supercronic + fila por polling

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 3

## Contexto

O sistema tem três planos decoplados que só se comunicam pelo banco (SPEC-000 §1). O plano de
**execução** precisa rodar as skills do Claude Code **sem humano no loop** (`claude -p
--dangerously-skip-permissions`), tanto **por cron** (criar/analisar/resumir em horários fixos)
quanto **por fila** (jobs que o dashboard/Nexus enfileiram em `agent_jobs`). Requisitos:

1. **Sem superfície HTTP pública** — o runner não recebe webhooks; ele faz *polling* do banco.
2. **Claim atômico sob concorrência** — vários ticks não podem pegar o mesmo job (já garantido no
   banco por `claim_agent_job` com `FOR UPDATE SKIP LOCKED`, ADR-0009); falta o lado do worker.
3. **Telemetria** — cada execução emite eventos em `agent_events` (start/step/decision/error/end)
   com `run_id` para correlação (SPEC-000 §11).
4. **Credenciais OAuth do Claude Code CLI** persistentes entre reinícios da máquina.
5. **Validação de fronteira** — nome de skill e args vêm da fila (entrada hostil): charset restrito
   + allowlist on-disk antes de virar comando (Regra de Segurança §validação).

## Decisão

**Uma máquina Fly.io (região `gru`) rodando [supercronic](https://github.com/aptible/supercronic)**
como PID 1 do processo de agendamento, lendo um `crontab` versionado. Sem `[http_service]` —
nenhuma porta exposta.

- **Imagem (`Dockerfile`):** `node:22-slim` + Claude Code CLI, `supercronic`, `wrangler`, `tsx`,
  `jq`, `python3` e Playwright/Chromium (usado a partir da Onda 9). Os scripts do runner vivem em
  `scripts/` e são copiados para a imagem.
- **Volume persistente** montado em `/root/.claude` (`fly.toml [mounts]`) guarda o **OAuth do CLI**
  — login uma vez, sobrevive a deploys/reinícios. Segredos (`SUPABASE_*`, `OPENAI_*`, etc.) vêm de
  `fly secrets` (nunca na imagem nem no git).
- **`crontab`:** `poll-agent-jobs.sh` a cada minuto (fila) + entradas de cron para as skills
  recorrentes (a skill de tráfego da Onda 2 como exemplo; análises/resumos entram nas Ondas 4/5).
- **`scripts/poll-agent-jobs.sh`:** lock por `mkdir` (mutex de processo na máquina) → `claim_agent_job`
  (RPC, claim atômico) → patch `claimed→running` → executa via `run-skill.sh` → patch
  `running→completed|failed`. **`trap` de saída** garante que um crash no meio marca o job `failed`
  (nunca fica preso em `running`). 1 job por tick (cadência previsível, custo controlado).
- **`scripts/run-skill.sh`:** valida o **nome da skill** (`^[a-z0-9-]+$` + `SKILL.md` on-disk) e o
  **charset dos args**, roda `claude -p --dangerously-skip-permissions --output-format stream-json`,
  faz `tee` do log e canaliza o stream para `emit-from-stream.py`.
- **`scripts/emit-from-stream.py`:** traduz o `stream-json` do CLI em linhas de `agent_events`
  (best-effort: telemetria nunca derruba o job).
- **Hook `.claude/hooks/emit-agent-event.py`:** emite `agent_events` por uso de tool dentro do CLI
  (PreToolUse/PostToolUse/Stop), complementando o stream com granularidade de ferramenta.

Toda persistência do runner é via **REST + `SUPABASE_SECRET_KEY`** (curl nos scripts shell, `urllib`
no Python) — **nunca** via MCP do Supabase (gotcha headless, ADR-0007).

## Consequências

- **Mais fácil:** operação 24/7 sem broker de fila (a tabela `agent_jobs` + RPC já são a fila,
  ADR-0009); deploy reproduzível por imagem; sem porta aberta reduz a superfície de ataque a zero do
  lado de rede inbound.
- **Mais difícil:** cron + polling têm granularidade de ~1 min (aceitável: jobs de IA levam minutos).
  Uma máquina = ponto único; escalar é rodar mais workers (o claim atômico já suporta N workers).
- **Risco:** OAuth do CLI no volume pode expirar — re-login manual raro. Telemetria best-effort pode
  perder um evento sob falha de rede; o estado canônico do job em `agent_jobs` (com `trap`) é a
  fonte da verdade, não os eventos.

## Alternativas consideradas

- **Webhook/inbound (QStash → HTTP no runner):** violaria "comunicação só via banco" (SPEC §1) e
  abriria porta pública. Rejeitado.
- **Vercel Cron disparando as skills:** o ambiente serverless da Vercel não roda o Claude Code CLI
  headless com Playwright/volume persistente. Vercel Cron fica para tarefas leves do dashboard.
- **Broker dedicado (SQS/Redis streams):** dependência extra sem ganho — a fila no Postgres com
  `SKIP LOCKED` já dá claim atômico e dedup por índice único parcial.
- **systemd timers numa VM crua:** mais peças para manter; supercronic é um binário único feito para
  containers (loga em stdout, respeita `TZ`, sem PID 1 zumbi).
