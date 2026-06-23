#!/usr/bin/env bash
# poll-agent-jobs.sh — 1 tick da fila agent_jobs (Onda 3). Rodado pelo supercronic a cada minuto.
#
# Fluxo: lock (mkdir) → claim_agent_job (atômico) → patch claimed→running → run-skill →
#        patch running→completed|failed. trap garante que crash em 'running' vira 'failed'.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

# shellcheck source=scripts/lib/runner-rest.sh
source "$SCRIPT_DIR/lib/runner-rest.sh"

WORKER="${FLY_MACHINE_ID:-$(hostname)}"
LOCK_DIR="${RUNNER_LOCK_DIR:-/tmp/agent-jobs.lock}"

# Mutex de processo na máquina: mkdir é atômico no POSIX. Se já existe, outro tick roda → saímos.
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  echo "poll: lock ocupado ($LOCK_DIR), outro tick ativo — saindo" >&2
  exit 0
fi

JOB_ID=""
JOB_DONE=0

cleanup() {
  local rc=$?
  # Se travamos com um job claimado/running e ainda não o finalizamos, marca failed (nunca preso).
  if [[ -n "$JOB_ID" && "$JOB_DONE" -eq 0 ]]; then
    sb_patch agent_jobs "id=eq.$JOB_ID" \
      "{\"status\":\"failed\",\"finished_at\":\"$(date -u +%FT%TZ)\",\"error\":\"runner crashed (rc=$rc) before completion\"}" \
      >/dev/null 2>&1 || true
    emit_event "$JOB_ID" "$JOB_ID" "poll-agent-jobs" "error" "" "{\"reason\":\"trap\",\"rc\":$rc}"
  fi
  rmdir "$LOCK_DIR" 2>/dev/null || true
}
trap cleanup EXIT

# 1) Claim atômico do job pending mais antigo (ou null se a fila está vazia).
CLAIMED="$(sb_rpc claim_agent_job "{\"worker\":\"$WORKER\"}")"
if [[ -z "$CLAIMED" || "$CLAIMED" == "null" ]]; then
  echo "poll: fila vazia" >&2
  exit 0
fi

JOB_ID="$(printf '%s' "$CLAIMED" | jq -r '.id')"
SKILL="$(printf '%s' "$CLAIMED" | jq -r '.skill')"
KIND="$(printf '%s' "$CLAIMED" | jq -r '.kind')"
ARGS_JSON="$(printf '%s' "$CLAIMED" | jq -c '.args // {}')"

if [[ -z "$JOB_ID" || "$JOB_ID" == "null" ]]; then
  echo "poll: claim retornou linha sem id — abortando" >&2
  JOB_ID=""
  exit 1
fi

echo "poll: claimado job=$JOB_ID skill=$SKILL kind=$KIND" >&2

# 2) claimed → running.
sb_patch agent_jobs "id=eq.$JOB_ID" \
  "{\"status\":\"running\",\"started_at\":\"$(date -u +%FT%TZ)\"}" >/dev/null

# 3) Executa a skill. run-skill valida skill/args e propaga o exit code real.
set +e
"$SCRIPT_DIR/run-skill.sh" "$SKILL" "$ARGS_JSON" "$JOB_ID" "$JOB_ID"
EXIT_CODE=$?
set -e

# 4) running → completed|failed (estado canônico do job).
if [[ "$EXIT_CODE" -eq 0 ]]; then
  sb_patch agent_jobs "id=eq.$JOB_ID" \
    "{\"status\":\"completed\",\"exit_code\":0,\"finished_at\":\"$(date -u +%FT%TZ)\"}" >/dev/null
  echo "poll: job=$JOB_ID completed" >&2
else
  sb_patch agent_jobs "id=eq.$JOB_ID" \
    "{\"status\":\"failed\",\"exit_code\":$EXIT_CODE,\"finished_at\":\"$(date -u +%FT%TZ)\",\"error\":\"run-skill exit $EXIT_CODE\"}" >/dev/null
  echo "poll: job=$JOB_ID failed (exit=$EXIT_CODE)" >&2
fi

JOB_DONE=1
exit 0
