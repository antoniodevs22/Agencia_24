#!/usr/bin/env bash
# Helpers de Supabase REST/RPC para os scripts shell do runner (Onda 3).
# Gotcha headless (ADR-0007): persistência via REST + SUPABASE_SECRET_KEY, NUNCA via MCP.
# A service_role ignora a RLS deny-by-default — é o único caminho de escrita do runner.
# Sem dependências além de curl + jq. `source` este arquivo; não o execute direto.

# Aborta com mensagem clara se uma env obrigatória faltar (nunca loga o valor).
require_env() {
  local name="$1"
  local value="${!name:-}"
  if [[ -z "$value" ]]; then
    echo "runner-rest: variável de ambiente obrigatória ausente: $name" >&2
    return 1
  fi
  printf '%s' "$value"
}

# URL base sem barras finais.
_sb_base() {
  local url
  url="$(require_env SUPABASE_URL)" || return 1
  printf '%s' "${url%%/}"
}

_sb_key() { require_env SUPABASE_SECRET_KEY; }

# Chama uma RPC SECURITY DEFINER (PostgREST). Imprime o corpo JSON no stdout.
# Uso: sb_rpc <function> <json-args>
sb_rpc() {
  local fn="$1" args="${2:-{}}" base key
  base="$(_sb_base)" || return 1
  key="$(_sb_key)" || return 1
  curl -fsS -X POST "$base/rest/v1/rpc/$fn" \
    -H "apikey: $key" \
    -H "Authorization: Bearer $key" \
    -H "Content-Type: application/json" \
    --data "$args"
}

# PATCH em linhas filtradas por query PostgREST.
# Uso: sb_patch <table> <query-string> <json-body>   (ex.: sb_patch agent_jobs "id=eq.$id" '{"status":"running"}')
sb_patch() {
  local table="$1" query="$2" body="$3" base key
  base="$(_sb_base)" || return 1
  key="$(_sb_key)" || return 1
  curl -fsS -X PATCH "$base/rest/v1/$table?$query" \
    -H "apikey: $key" \
    -H "Authorization: Bearer $key" \
    -H "Content-Type: application/json" \
    -H "Prefer: return=minimal" \
    --data "$body"
}

# INSERT de uma linha. Uso: sb_insert <table> <json-body>
sb_insert() {
  local table="$1" body="$2" base key
  base="$(_sb_base)" || return 1
  key="$(_sb_key)" || return 1
  curl -fsS -X POST "$base/rest/v1/$table" \
    -H "apikey: $key" \
    -H "Authorization: Bearer $key" \
    -H "Content-Type: application/json" \
    -H "Prefer: return=minimal" \
    --data "$body"
}

# Emite uma linha em agent_events (best-effort: telemetria nunca derruba o caller).
# Uso: emit_event <run_id> <agent_job_id|null> <agent_name> <event_type> [tool_name] [payload-json]
emit_event() {
  local run_id="$1" job_id="$2" name="$3" event_type="$4" tool="${5:-}" payload="${6:-null}"
  local job_field tool_field
  if [[ "$job_id" == "null" || -z "$job_id" ]]; then
    job_field="null"
  else
    job_field="\"$job_id\""
  fi
  if [[ -z "$tool" ]]; then
    tool_field="null"
  else
    tool_field="\"$tool\""
  fi
  local body
  body="$(printf '{"run_id":"%s","agent_job_id":%s,"agent_name":"%s","agent_type":"system","event_type":"%s","tool_name":%s,"payload":%s}' \
    "$run_id" "$job_field" "$name" "$event_type" "$tool_field" "$payload")"
  sb_insert agent_events "$body" >/dev/null 2>&1 || \
    echo "runner-rest: emit_event($event_type) falhou (best-effort, ignorado)" >&2
}
