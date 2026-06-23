# Spec — Runner Fly.io (cron + fila de `agent_jobs`)

> **Onda 3.** Plano de execução headless do sistema. Fonte do *o quê*: SPEC-000 §8 (Onda 3) e §10.
> Decisão estrutural: ADR-0001. Contrato da fila: ADR-0009. Runtime das skills: ADR-0007.

## Objetivo

Executar skills do Claude Code **sem humano no loop**, 24/7, disparadas por **cron** (horários
fixos) e por **fila** (`agent_jobs`), emitindo telemetria em `agent_events` e mantendo o estado
canônico de cada job no banco. **Nenhuma superfície HTTP pública** — só polling do Supabase.

## Componentes (arquivos)

| Arquivo | Papel |
|---|---|
| `Dockerfile` | Imagem do runner: Node 22 + Claude Code CLI + supercronic + wrangler + tsx + jq + python3 + Playwright/Chromium. |
| `fly.toml` | App `meta-ads-agents`, região `gru`, volume `/root/.claude` (OAuth do CLI), **sem** `http_service`. |
| `crontab` | Agenda lida pelo supercronic: `poll-agent-jobs.sh` a cada minuto + skills recorrentes. |
| `scripts/lib/runner-rest.sh` | Helpers curl para Supabase REST/RPC (claim, patch, insert) usados pelos scripts shell. |
| `scripts/poll-agent-jobs.sh` | Tick da fila: lock → claim → executa → patch de status, com `trap` de crash. |
| `scripts/run-skill.sh` | Valida skill+args, roda `claude -p ... stream-json`, `tee` de log, pipe p/ emit. |
| `scripts/emit-from-stream.py` | Traduz o `stream-json` do CLI em linhas de `agent_events`. |
| `.claude/hooks/emit-agent-event.py` | Hook do CLI: emite `agent_events` por uso de tool. |

## Contrato da fila (consumo)

Produtor (dashboard/Nexus) insere em `agent_jobs`:
`{client_id?, landing_page_id?, skill, kind, args, status:'pending'}`. O índice único parcial
garante **≤1 job ativo** (`pending|claimed|running`) por `(client_id,kind)` e por
`(landing_page_id,kind)` — duplicados são rejeitados pelo banco, não pelo worker.

**Ciclo de vida de um job (worker):**

```
pending --claim_agent_job--> claimed --patch--> running --run-skill--> completed
                                                    │
                                                    └── (exit≠0 | crash/trap) ──> failed
```

- **claim:** `rpc('claim_agent_job', {worker})` retorna a linha (já `claimed`) ou `null` (fila vazia).
  `FOR UPDATE SKIP LOCKED` torna o claim seguro com N workers (ADR-0009).
- **lock de processo:** `mkdir "$LOCK_DIR"` é o mutex atômico do POSIX; se já existe, o tick sai
  (outro tick roda). `trap` remove o lock e, se o job não terminou, marca `failed` + `error`.
- **1 job por tick:** cadência previsível; jobs longos não bloqueiam o cron (o lock impede sobreposição).

## Contrato da execução (`run-skill.sh`)

1. **Validação de fronteira (entrada hostil):** `SKILL` casa `^[a-z0-9-]+$` **e** existe
   `.claude/skills/<SKILL>/SKILL.md` (allowlist on-disk; nunca texto livre vira comando). `ARGS`
   (JSON) passa por allowlist de charset; é entregue à skill como **dado**, nunca interpolado em shell.
2. Roda `claude -p "<prompt>" --dangerously-skip-permissions --output-format stream-json --verbose`.
3. `tee` do stream para `logs/<run_id>.jsonl` **e** pipe para `emit-from-stream.py`
   (`--run-id`, `--agent-job-id`, `--agent-name`).
4. Propaga o **exit code real** do CLI (via `PIPESTATUS`), não o do `tee`/emit.

## Telemetria (`agent_events`, append-only)

`emit-from-stream.py` mapeia o `stream-json`:

| Linha do stream | `event_type` | Campos |
|---|---|---|
| `type:"system"` (init) | `start` | `run_id`, `agent_name`, `agent_type:'skill'` |
| `assistant` com `tool_use` | `decision` | `tool_name`, `payload` (input resumido) |
| `user`/`tool_result` | `step` | `tool_name` |
| `type:"result"` (`is_error`) | `error` | `payload.error` |
| `type:"result"` (sucesso) | `end` | `payload` (duração, custo) |

Telemetria é **best-effort**: falha de rede no emit **nunca** derruba o job (o estado canônico é
`agent_jobs`). **Sem PII** nos payloads (SPEC §11).

## Segurança

- **Validação antes de tudo** (Regra de Segurança): skill/args validados antes de virar `claude -p`.
- **Segredos** só via `fly secrets` (runner) / `.env.local` (dev) — nunca na imagem nem no git.
  Persistência via `SUPABASE_SECRET_KEY` (service_role ignora RLS deny-by-default).
- **Sem inbound:** sem `http_service` no `fly.toml`; toda comunicação é polling de saída.
- **Least privilege:** o runner só precisa de REST do Supabase + MCP da Meta (nas skills) + OpenAI
  (imagem). Não tem credencial de dashboard.

## Critérios de aceite (Onda 3)

1. `bash -n` em todos os `.sh` e `python3 -m py_compile` nos `.py` — sem erro de sintaxe.
2. Um job inserido em `agent_jobs` (`status:'pending'`) é **claimado**, executado e marcado
   `completed` (ou `failed` no erro); `agent_events` recebe `start`…`end` com o mesmo `run_id`.
3. Lock impede dois ticks simultâneos; `trap` marca `failed` se o processo morre em `running`.
4. Índice único parcial barra um 2º job ativo da mesma `(client_id,kind)`.
5. Cron dispara a skill da Onda 2.

> **Fora do gate de código (operação real):** build da imagem (`flyctl`/Docker) e deploy no Fly,
> login OAuth do CLI no volume — feitos quando o usuário for operar de fato (NOTES §3/§6).
