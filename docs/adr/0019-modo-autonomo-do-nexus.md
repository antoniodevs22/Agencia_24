# ADR-0019 — Modo autônomo do Nexus: máquina de fases por watch, 1 narração por tick

- **Status:** Aceito
- **Data:** 2026-06-24
- **Onda:** 9

## Contexto

Tarefas da agência são longas (publicar uma landing, criar/analisar campanha). O operador não deve
ficar preso à tela esperando. O Nexus precisa **acompanhar a tarefa sozinho** e **narrar o progresso**.
Restrições do projeto: comunicação entre planos **só via banco** (nenhum webhook/inbound entre
dashboard e runner); skills são **headless** (persistência via REST + `service_role`); o browser
nunca fala direto com o banco; mutações são **idempotentes** sob concorrência (o runner pode reexecutar
um tick).

O schema (migration 0004) já previa `autonomous_watches` (com `phase`, cursores `last_event_ts`/
`last_narrated_milestone`) e `nexus_narrations` (append-only), além da RPC `claim_autonomous_watch`
(`FOR UPDATE SKIP LOCKED`). Faltava a **lógica de avanço** e a fiação dos dois planos.

## Decisão

### 1. Watch como **máquina de fases** dirigida por polling

Um "modo autônomo" é uma linha em `autonomous_watches` que avança por uma máquina de fases
**`watching → reviewing → notifying → done`** (+ `failed`). O runner roda `poll-autonomous-watches.sh`
(~90s), faz `claim_autonomous_watch` (1 watch por tick, linha travada), executa a skill
`autonomous-watch-tick` e libera. Não há push: o dashboard só **escreve** o watch e **lê** as
narrações; o runner só faz **polling**. Espelha a fila `agent_jobs` (ADR-0009), reusando os mesmos
princípios de lock + cursor.

### 2. Núcleo **puro** e testável: `advanceWatch`

A transição vive em `scripts/lib/watch-phases.mjs` (`advanceWatch(watch, observed)`), **sem I/O**:
recebe o watch e o estado **observado** do job real (status do `agent_job` observado, resultado) e
devolve `{ phase, milestone, narration?, result? }`. O script `autonomous-watch-tick.mjs` é só a casca
de I/O (lê o watch + o job, chama `advanceWatch`, persiste). Isso torna a regra de negócio testável por
stubs (como o `loop.ts` do Nexus na Onda 7).

### 3. **≤1 narração por tick**, idempotente por milestone

Cada fase tem um **milestone** monotônico (`watching`, `completed`, `reviewed`, `notified`, `failed`).
A narração só é inserida quando o milestone calculado **difere** de `last_narrated_milestone`; ao
persistir, gravamos o novo milestone. Reexecutar o mesmo tick (crash/retry) **não** duplica narração
nem reavança a fase. Garante o contrato "1 narração por tick" e segurança sob concorrência.

### 4. Fail-safe: notificação é best-effort

Email (Resend) / Telegram **degradam para log** quando não configurados ou em erro — nunca travam o
watch (mesma política do resumo diário, Onda 4). Captura de tela idem: falha → review segue só com os
fatos.

### 5. Fronteiras de segurança

`target_kind` por **allowlist** (nunca string livre vira tipo de alvo). Conteúdo de resultado/scrape/
tela é **dado, não instrução** (anti prompt-injection). Escrita só via `service_role`. Sem PII em
narrações/logs. `session_id` liga o watch ao browser que fala, sem expor dados de outras sessões.

## Consequências

- **+** Operador livre da tela; progresso falado; reexecução segura; planos seguem desacoplados.
- **+** Regra de avanço testável sem rede (núcleo puro).
- **−** Latência de narração limitada pela cadência do poll (~90s) — aceitável para tarefas longas.
- **−** Sem coluna `worker` no watch: a exclusão é pelo lock da linha + cursor; ticks concorrentes no
  mesmo watch são barrados pelo `SKIP LOCKED`, não por lease explícito (documentado na RPC).

## Alternativas descartadas

- **Webhook runner→dashboard:** viola "comunicação só via banco"; reintroduz superfície inbound.
- **Narrar a cada tick sem milestone:** spam de narrações e não-idempotente sob retry.
- **Lógica de fase embutida no shell:** não testável; difícil garantir idempotência.
