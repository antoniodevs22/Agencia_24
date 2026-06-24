# Threat model (STRIDE) — Dashboard web + API (Ondas 6–11)

- **Superfície:** dashboard Next.js (Vercel) + API Hono (`/api/*`): auth, leituras server-side,
  Nexus (chat/confirm/stt/tts), editor de LP, modo autônomo, health. Ver ADR-0005/0006/0022.
- **Ativos:** sessão do operador, `SUPABASE_SECRET_KEY`, `AUTH_SECRET`, dados de clientes/campanhas,
  fila `agent_jobs`.
- **Confiança:** todo body/query/header é **hostil** (mesmo autenticado); só o que o servidor deriva
  (sessão verificada, env) é confiável.

## S — Spoofing

- **Ameaça:** acesso sem sessão; reuso/forja de cookie.
- **Mitigação:** middleware exige sessão (JWT HS256/`AUTH_SECRET`, cookie `httpOnly`/`Secure`/
  `SameSite=Lax`) em tudo menos `/login` e `/api/auth/*`; rota não-pública sem sessão → 401/redirect.
  Login com hash SHA-256 em tempo constante + **rate limit** por IP. *(auth testada)*

## T — Tampering

- **Ameaça:** payload malicioso (campos extras, tipos errados, ids forjados).
- **Mitigação:** **Zod em toda fronteira**; allowlists (intent→skill no Nexus, target_kind no autônomo,
  campo/forma por seção no editor); ids da Meta por charset numérico; UUID por regex. `update()`/PATCH
  exigem filtro (nunca UPDATE total). *(allowlists e edit-path testados)*

## R — Repudiation

- **Ameaça:** ação sem rastro.
- **Mitigação:** mutações via fila deixam `agent_jobs` + `operation_logs`; **correlation id**
  (`X-Request-Id`) liga a request ao log do servidor (Onda 11). Logs estruturados sem PII.

## I — Information disclosure — **risco central**

- **Ameaça:** vazar `SUPABASE_SECRET_KEY`/`AUTH_SECRET`, dados de clientes ou **stack** ao cliente.
- **Mitigação:** leitura/escrita do banco **só server-side** via `service_role` (`server-only`); o
  browser nunca fala com o Supabase (`connect-src 'self'`). **`app.onError` sanitiza** o erro (sem
  stack/detalhe; só `request_id`). Logger **NO-PII** com `redact()`. Segredos só em env (Vercel),
  nunca em `NEXT_PUBLIC_*`. CSP por nonce; headers de segurança em toda resposta.

## D — Denial of service

- **Ameaça:** flood em rotas caras (LLM/STT/TTS/publish) ou no login.
- **Mitigação:** **rate limit por IP** no login e nas rotas de mutação/custo (`checkApiRateLimit`,
  Onda 11); publish é idempotente (índice único parcial). Fail-open só no rate limit (auth segura).

## E — Elevation of privilege

- **Ameaça:** o dashboard/Nexus executar skill ou mutar Meta direto do request.
- **Mitigação:** o dashboard **nunca executa skill** — só enfileira `agent_jobs`; escrita do Nexus é
  **confirmação em dois turnos** com token assinado (Onda 7); ativação revalida e aborta na dúvida
  (Onda 5). Texto livre nunca vira nome de skill/campo/id (allowlist + charset).
