#!/usr/bin/env python3
"""emit-agent-event.py — hook do Claude Code que emite agent_events por uso de tool (Onda 3).

Configurado em settings.json (PreToolUse/PostToolUse/Stop), o CLI invoca este hook passando o
payload do evento como JSON no stdin. Emitimos uma linha em agent_events com granularidade de
ferramenta, complementando o emit-from-stream.py (que vê o stream do `claude -p`).

Contratos:
- BEST-EFFORT e NÃO-BLOQUEANTE: sai SEMPRE com código 0 e nunca imprime decisão de bloqueio, para
  jamais travar uma tool call (o runner não pode parar por causa de telemetria).
- Sem PII: só nome da tool + flags; nunca o conteúdo cru de inputs/outputs sensíveis.
- run_id por correlação vem de CLAUDE_RUN_ID (setado pelo run-skill.sh) ou do session_id do hook.

Stdlib apenas.
"""
from __future__ import annotations

import json
import os
import sys
import urllib.error
import urllib.request

# Mapeia o nome do hook do CLI → event_type do enum agent_event_type.
HOOK_TO_EVENT = {
    "PreToolUse": "decision",
    "PostToolUse": "step",
    "Stop": "end",
    "SubagentStop": "step",
    "Notification": "step",
    "SessionStart": "start",
}


def emit(row: dict) -> None:
    base_url = os.environ.get("SUPABASE_URL", "").strip()
    secret = os.environ.get("SUPABASE_SECRET_KEY", "").strip()
    if not base_url or not secret:
        return  # sem credenciais: no-op silencioso
    url = base_url.rstrip("/") + "/rest/v1/agent_events"
    req = urllib.request.Request(url, data=json.dumps(row).encode("utf-8"), method="POST")
    req.add_header("apikey", secret)
    req.add_header("Authorization", f"Bearer {secret}")
    req.add_header("Content-Type", "application/json")
    req.add_header("Prefer", "return=minimal")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            resp.read()
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError):
        pass  # best-effort


def main() -> int:
    try:
        payload = json.load(sys.stdin)
    except (json.JSONDecodeError, ValueError):
        return 0  # nada a fazer; nunca bloqueia

    if not isinstance(payload, dict):
        return 0

    hook_name = payload.get("hook_event_name") or payload.get("hook_event") or ""
    event_type = HOOK_TO_EVENT.get(hook_name, "step")
    run_id = os.environ.get("CLAUDE_RUN_ID") or payload.get("session_id") or "hook"

    emit({
        "run_id": run_id,
        "agent_job_id": os.environ.get("CLAUDE_AGENT_JOB_ID") or None,
        "agent_name": payload.get("tool_name") or hook_name or "hook",
        "agent_type": "tool",
        "event_type": event_type,
        "tool_name": payload.get("tool_name"),
        "payload": {"hook": hook_name},
    })
    return 0


if __name__ == "__main__":
    # Blindagem final: qualquer exceção inesperada vira exit 0 (nunca bloqueia a tool).
    try:
        sys.exit(main())
    except Exception:  # noqa: BLE001 - telemetria não-crítica
        sys.exit(0)
