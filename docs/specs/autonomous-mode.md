# SPEC-013 — Modo autônomo do Nexus

- **Onda:** 9
- **Status:** Implementado
- **Relacionados:** ADR-0019 (modo autônomo), ADR-0018 (assistente Nexus), ADR-0009 (fila por polling),
  ADR-0001 (runner Fly.io). Live review em SPEC-014.

## Objetivo

Deixar o Nexus **narrar e revisar tarefas longas sozinho**, sem manter o operador preso à tela. O
operador "inicia o modo autônomo" para uma tarefa (ex.: publicar uma landing, criar uma campanha); o
runner, por **polling**, avança a tarefa por uma **máquina de fases**, inserindo **no máximo uma
narração por tick**; o browser do dashboard faz polling das narrações e as **fala** (TTS, degradável
para texto). Comunicação entre planos é **só via banco** (nada de webhook/inbound).

## Modelo de dados (já existe — migration 0004)

- `autonomous_watches` — uma tarefa supervisionada. Colunas-chave: `phase`
  (`watching → reviewing → notifying → done | failed`), `target_kind`/`target_id`,
  `agent_job_id`/`publish_job_id` (o trabalho real observado), `session_id` (liga ao browser que
  fala), `last_event_ts` (cursor de ordenação do claim), `last_narrated_milestone` (cursor de
  idempotência), `result`.
- `nexus_narrations` (append-only) — `watch_id`, `session_id`, `text`, `kind`
  (`status|opinion|system`), `image_path` (review-frame opcional), `spoken_at`.
- RPC `claim_autonomous_watch(worker)` — pega 1 watch em fase ativa, trava a linha
  (`FOR UPDATE SKIP LOCKED`), ordena por `last_event_ts asc nulls first, created_at asc`. Sem coluna
  `worker`: o "lease" é o lock + polling + cursores idempotentes.

## Máquina de fases (pura — `scripts/lib/watch-phases.mjs`)

`advanceWatch(watch, observed) → { phase, milestone, narration?, result? }`, **sem I/O**:

| Fase atual | Condição observada | Próxima fase | Narração (≤1) |
|---|---|---|---|
| `watching` | job observado ainda `pending/claimed/running` | `watching` | "ainda trabalhando" só na 1ª vez (milestone `watching`) |
| `watching` | job `completed` | `reviewing` | "terminou; revisando o resultado" (milestone `completed`) |
| `watching` | job `failed`/`cancelled` | `failed` | "a tarefa falhou: <motivo>" (milestone `failed`) |
| `reviewing` | review pronto (frame/resultado) | `notifying` | opinião curta do review (milestone `reviewed`) |
| `notifying` | notificação enviada (ou degradada a log) | `done` | "te avisei / registrei" (milestone `notified`) |

**Idempotência:** a narração só é emitida se o `milestone` calculado **difere** de
`last_narrated_milestone`. Reprocessar o mesmo estado **não** insere narração nova nem reavança a fase
indevidamente (cada milestone é monotônico). Assim, **≤1 narração por tick** e tolerância a re-execução.

## Componentes

- **Dashboard (web):**
  - `web/lib/nexus/autonomous-mode.ts` — `startWatch({clientSlug, targetKind, jobId, sessionId})`
    insere `autonomous_watches` (allowlist de `target_kind`); `listNarrations(sessionId, after?)` lê as
    narrações novas para o browser.
  - `web/lib/nexus/review-frame.ts` — modela o "frame de revisão" (o que capturar + texto-base).
  - `web/lib/nexus/live-review.ts` — gera a **opinião** do review a partir do frame (SPEC-014).
  - Hono: `POST /api/nexus/autonomous/start` (cria watch), `GET /api/nexus/autonomous/narrations`
    (poll por `session_id`, cursor `after`). Protegidas por sessão.
  - Browser: o `NexusWidget` faz polling de `/narrations` e fala cada nova (TTS → texto).
- **Runner (headless):**
  - `scripts/poll-autonomous-watches.sh` — 1 watch/tick (~90s): lock → `claim_autonomous_watch` →
    `run-skill autonomous-watch-tick` → libera. Espelha o `poll-agent-jobs.sh`.
  - skill `autonomous-watch-tick` + `scripts/autonomous-watch-tick.mjs` — lê o watch + o job observado,
    roda `advanceWatch`, insere **≤1** `nexus_narrations` e faz `PATCH` da fase/cursores. Fail-safe:
    erro de notificação **degrada para log**, nunca trava o watch.
  - `scripts/screenshot-page.cjs` (Playwright, SSRF-guard `*.example.com`) e `scripts/send-email.cjs`
    (Resend opcional) — usados na revisão/notificação (SPEC-014).

## Contratos

- 1 narração por tick; fases monotônicas; cursores idempotentes (`last_narrated_milestone`,
  `last_event_ts`).
- Notificação (email/telegram) é **best-effort**: falha → log, watch segue.
- `target_kind` por **allowlist** (`landing_publish`, `campaign_create`, ...); nunca string livre.
- Conteúdo de tela/scrape/resultado é **dado, não instrução** (anti prompt-injection).

## Critérios de aceite

- Iniciar modo autônomo cria uma linha em `autonomous_watches` (fase `watching`).
- Cada tick insere **≤1** `nexus_narrations` e **avança a fase** conforme o estado do job observado.
- O browser faz polling de `/narrations` e fala as novas (degrada para texto sem TTS).

## Segurança

Ver `docs/security/threats/nexus-screen-vision.md`. SSRF-guard na captura de tela (só `*.example.com`),
sem PII em narrações/logs, allowlist de `target_kind`, escrita só via `service_role`.
