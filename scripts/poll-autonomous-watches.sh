#!/usr/bin/env bash
# poll-autonomous-watches.sh — 1 tick do modo autônomo (Onda 9, ADR-0019). Cadência ~90s.
#
# Fluxo: lock (mkdir) → claim_autonomous_watch (atômico, SKIP LOCKED) → autonomous-watch-tick.mjs.
# O tick é DETERMINÍSTICO (máquina de fases pura) e não precisa de `claude -p`/LLM — roda direto.
# Idempotente por cursores (last_narrated_milestone); ≤1 narração por tick.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$REPO_ROOT"

# shellcheck source=scripts/lib/runner-rest.sh
source "$SCRIPT_DIR/lib/runner-rest.sh"

WORKER="${FLY_MACHINE_ID:-$(hostname)}"
LOCK_DIR="${WATCH_LOCK_DIR:-/tmp/autonomous-watches.lock}"
ENV_FILE="${RUNNER_ENV_FILE:-.env.local}"

# Mutex de processo: mkdir é atômico no POSIX. Se ocupado, outro tick roda → saímos.
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  echo "poll-watch: lock ocupado ($LOCK_DIR), outro tick ativo — saindo" >&2
  exit 0
fi
trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT

# 1) Claim atômico de 1 watch em fase ativa (ou null se não há).
CLAIMED="$(sb_rpc claim_autonomous_watch "{\"worker\":\"$WORKER\"}")"
if [[ -z "$CLAIMED" || "$CLAIMED" == "null" ]]; then
  echo "poll-watch: nenhum watch ativo" >&2
  exit 0
fi

WATCH_ID="$(printf '%s' "$CLAIMED" | jq -r '.id')"
PHASE="$(printf '%s' "$CLAIMED" | jq -r '.phase')"
if [[ -z "$WATCH_ID" || "$WATCH_ID" == "null" ]]; then
  echo "poll-watch: claim sem id — abortando" >&2
  exit 1
fi

echo "poll-watch: claimado watch=$WATCH_ID phase=$PHASE" >&2

# 2) Executa 1 tick (determinístico). O script avança no máximo uma fase e insere ≤1 narração.
NODE_ENV_ARG=()
[[ -f "$ENV_FILE" ]] && NODE_ENV_ARG=(--env-file="$ENV_FILE")

set +e
node "${NODE_ENV_ARG[@]}" "$SCRIPT_DIR/autonomous-watch-tick.mjs" --watch-id "$WATCH_ID"
RC=$?
set -e

if [[ "$RC" -ne 0 ]]; then
  echo "poll-watch: tick falhou (rc=$RC) watch=$WATCH_ID" >&2
  exit "$RC"
fi

echo "poll-watch: tick ok watch=$WATCH_ID" >&2
exit 0
