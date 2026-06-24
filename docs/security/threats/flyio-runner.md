# Threat model (STRIDE) — Runner headless Fly.io (Ondas 3–11)

- **Superfície:** máquina Fly com supercronic + `claude -p --dangerously-skip-permissions`. **Sem HTTP
  público** (`fly.toml` sem `http_service`). Fala com Supabase (REST) e Meta (MCP). Ver ADR-0001/0007.
- **Ativos:** `SUPABASE_SECRET_KEY`, OAuth do Claude Code (volume Fly), token da Meta (dentro do MCP),
  fila `agent_jobs`/`autonomous_watches`, integridade do gasto na Meta.
- **Confiança:** args de skill (vêm da fila), conteúdo de scrape/tela/insights são **dado hostil**.

## S — Spoofing

- **Ameaça:** processo forjar identidade de worker / claimar job alheio.
- **Mitigação:** sem superfície inbound (nada a falsificar de fora). O claim é atômico no banco
  (`claim_agent_job`/`claim_autonomous_watch`, `FOR UPDATE SKIP LOCKED`); o "worker" é só rótulo de
  telemetria. Acesso ao banco só com `service_role` (segredo no env do runner).

## T — Tampering

- **Ameaça:** nome de skill/args da fila virarem comando arbitrário (injection).
- **Mitigação:** `run-skill.sh` valida **charset** do nome (`^[a-z0-9-]+$`) + **presença on-disk**
  (allowlist) e dos args (charset, entregues como **dado**, sem `eval`). Conteúdo extraído é dado, não
  instrução (anti prompt-injection nos subagents/skills).

## R — Repudiation

- **Ameaça:** execução sem rastro.
- **Mitigação:** `agent_events` (`run_id`, start/step/decision/error/end) por execução + `operation_logs`
  por mutação; `trap` marca `failed` se o tick crashar (nunca fica preso em `running`).

## I — Information disclosure

- **Ameaça:** vazar `SUPABASE_SECRET_KEY`/token Meta/OAuth; PII em logs.
- **Mitigação:** segredos só via `fly secrets` (env), **nunca** no código/git; token Meta vive **dentro
  do MCP** (sem env); OAuth do Claude em **volume** Fly. Logs/telemetria **sem PII** (só métricas/ids);
  `lp_events` é NO-PII por construção. `require_env` nunca loga o valor.

## D — Denial of service

- **Ameaça:** ticks sobrepostos; watch/job preso girando.
- **Mitigação:** **lock `mkdir`** (atômico) por poller impede sobreposição; `SKIP LOCKED` evita
  contenção; watches terminam em `done`/`failed`; cron minuto-a-minuto com cadência controlada.

## E — Elevation of privilege — **risco central (gasto real)**

- **Ameaça:** ligar campanha/gastar dinheiro indevidamente.
- **Mitigação:** **campanha nasce sempre PAUSED**; ativação (única mutação que gasta) roda em **duas
  fases** com guard que **aborta na dúvida** e revalida no commit (Onda 5); orçamento revalidado no
  servidor (centavos); idempotência por upsert em `meta_*_id`. Skills de análise **não têm** tools de
  escrita (least privilege).
