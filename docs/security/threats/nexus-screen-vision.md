# Threat model (STRIDE) — Modo autônomo & live review do Nexus (Onda 9)

- **Superfícies:** `POST /api/nexus/autonomous/start` e `GET /api/nexus/autonomous/narrations`
  (dashboard, gate de sessão); skill `autonomous-watch-tick` + `scripts/{screenshot-page,send-email}.cjs`
  (runner headless). Ver SPEC-013/014, ADR-0019/0020.
- **Ativos:** `autonomous_watches`, `nexus_narrations`, bucket privado `nexus-review`,
  `SUPABASE_SECRET_KEY`, rede interna (alvo de SSRF).
- **Confiança:** resultado de job, conteúdo de tela e scrape são **dado hostil**, nunca instrução.

## S — Spoofing

- **Ameaça:** iniciar/ler watch de outra sessão; narração injetada por terceiro.
- **Mitigação:** `start`/`narrations` exigem **sessão**; o feed é filtrado por `session_id`. Narrações só
  são escritas pelo runner via `service_role`. `target_kind` por **allowlist** (string livre não vira alvo).

## T — Tampering

- **Ameaça:** forçar transição de fase indevida ou narração duplicada via retry.
- **Mitigação:** transição só em `advanceWatch` (puro, monotônico); narração condicionada a
  `milestone ≠ last_narrated_milestone`; cursores persistidos. Reexecução não duplica nem reavança.
  *(testado)*

## R — Repudiation

- **Ameaça:** avanço de tarefa sem rastro.
- **Mitigação:** cada tick deixa narração (append-only, com `created_at`) e/ou `result`/cursor no watch;
  notificação enviada registra no log do runner.

## I — Information disclosure — **risco central (PII / segredo)**

- **Ameaça:** PII em narração/log/screenshot; vazar `SUPABASE_SECRET_KEY`; screenshot público.
- **Mitigação:** narrações e logs **sem PII** (só fatos saneados do resultado); screenshots no bucket
  **privado** `nexus-review`; segredo só via env do runner (`fly secrets`), nunca em código/git; erros
  truncados. Conteúdo de tela vira `factsText` saneado, não HTML cru.

## D — Denial of service

- **Ameaça:** watch preso travando o poller; flood de narrações.
- **Mitigação:** `claim_autonomous_watch` usa `SKIP LOCKED` (1 watch/tick, sem bloquear a fila);
  cadência ~90s; ≤1 narração/tick; fases terminam em `done`/`failed` (não giram para sempre).
  Notificação/captura têm timeout e são best-effort.

## E — Elevation of privilege — **SSRF (risco central)**

- **Ameaça:** usar a captura de tela para alcançar rede interna / metadata / loopback (SSRF).
- **Mitigação:** `screenshot-page.cjs` só navega para **https + host `*.example.com`**, **bloqueia**
  credenciais na URL, IP/loopback/host interno; violação **aborta** a captura. Mesma doutrina de
  allowlist por sufixo do Worker de tracking (Onda 10). A review degrada para só os fatos.
