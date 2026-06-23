#!/usr/bin/env python3
"""emit-from-stream.py — traduz o stream-json do Claude Code CLI em linhas de agent_events (Onda 3).

Lê o stream-json (uma linha JSON por evento) no stdin e POSTa em agent_events via REST
(SUPABASE_URL + SUPABASE_SECRET_KEY). Telemetria é BEST-EFFORT: qualquer falha aqui é logada no
stderr e ignorada — nunca derruba o job (o estado canônico vive em agent_jobs). Sem PII nos payloads.

Stdlib apenas (sem dependências no runner). Uso:
    claude ... --output-format stream-json | emit-from-stream.py --run-id R [--agent-job-id J] [--agent-name N]
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request

VALID_EVENT_TYPES = {"start", "step", "decision", "error", "end"}


def _require_env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        # Sem credenciais não há como emitir; degradamos para no-op silencioso (best-effort).
        raise RuntimeError(f"env ausente: {name}")
    return value


def post_event(base_url: str, secret: str, row: dict) -> None:
    """POST best-effort em agent_events. Engole erros de rede/HTTP (telemetria não é crítica)."""
    if row.get("event_type") not in VALID_EVENT_TYPES:
        return
    url = base_url.rstrip("/") + "/rest/v1/agent_events"
    data = json.dumps(row).encode("utf-8")
    req = urllib.request.Request(url, data=data, method="POST")
    req.add_header("apikey", secret)
    req.add_header("Authorization", f"Bearer {secret}")
    req.add_header("Content-Type", "application/json")
    req.add_header("Prefer", "return=minimal")
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            resp.read()
    except (urllib.error.URLError, urllib.error.HTTPError, TimeoutError) as exc:
        print(f"emit-from-stream: POST agent_events falhou (ignorado): {exc}", file=sys.stderr)


def _summarize(value: object, limit: int = 500) -> object:
    """Resume um payload para caber/evitar volume. NUNCA inclui credenciais; trunca strings longas."""
    try:
        text = json.dumps(value)[:limit]
        return json.loads(text) if text and text[0] in "[{" else text
    except (TypeError, ValueError):
        return str(value)[:limit]


def map_line(line: dict, ctx: dict) -> list[dict]:
    """Mapeia uma linha do stream-json para 0+ linhas de agent_events."""
    base = {
        "run_id": ctx["run_id"],
        "agent_job_id": ctx["agent_job_id"],
        "agent_name": ctx["agent_name"],
        "agent_type": "skill",
    }
    t = line.get("type")
    rows: list[dict] = []

    if t == "system" and line.get("subtype") == "init":
        rows.append({**base, "event_type": "start", "tool_name": None, "payload": None})
    elif t == "assistant":
        for block in line.get("message", {}).get("content", []) or []:
            if isinstance(block, dict) and block.get("type") == "tool_use":
                rows.append({
                    **base,
                    "event_type": "decision",
                    "tool_name": block.get("name"),
                    "payload": {"input": _summarize(block.get("input"))},
                })
    elif t == "user":
        for block in line.get("message", {}).get("content", []) or []:
            if isinstance(block, dict) and block.get("type") == "tool_result":
                rows.append({
                    **base,
                    "event_type": "step",
                    "tool_name": None,
                    "payload": {"is_error": bool(block.get("is_error", False))},
                })
    elif t == "result":
        is_error = bool(line.get("is_error", False)) or line.get("subtype") not in (None, "success")
        rows.append({
            **base,
            "event_type": "error" if is_error else "end",
            "tool_name": None,
            "payload": {
                "duration_ms": line.get("duration_ms"),
                "num_turns": line.get("num_turns"),
                "total_cost_usd": line.get("total_cost_usd"),
                "subtype": line.get("subtype"),
            },
        })
    return rows


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--run-id", required=True)
    parser.add_argument("--agent-job-id", default="null")
    parser.add_argument("--agent-name", default="unknown")
    opts = parser.parse_args()

    agent_job_id = None if opts.agent_job_id in ("", "null") else opts.agent_job_id
    ctx = {
        "run_id": opts.run_id,
        "agent_job_id": agent_job_id,
        "agent_name": opts.agent_name,
    }

    try:
        base_url = _require_env("SUPABASE_URL")
        secret = _require_env("SUPABASE_SECRET_KEY")
    except RuntimeError as exc:
        # Sem credenciais: drena o stdin para não quebrar o pipe, mas não emite.
        print(f"emit-from-stream: {exc} — telemetria desabilitada", file=sys.stderr)
        for _ in sys.stdin:
            pass
        return 0

    for raw in sys.stdin:
        raw = raw.strip()
        if not raw:
            continue
        try:
            line = json.loads(raw)
        except json.JSONDecodeError:
            continue  # linha não-JSON (log solto) — ignora
        if not isinstance(line, dict):
            continue
        for row in map_line(line, ctx):
            post_event(base_url, secret, row)
    return 0


if __name__ == "__main__":
    sys.exit(main())
