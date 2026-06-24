# SPEC — Hardening, observabilidade & CI/CD (Onda 11)

- **Onda:** 11
- **Status:** Implementado
- **Relacionados:** ADR-0022 (observabilidade + erro global + proteção de endpoints),
  ADR-0023 (CI/CD), ADR-0006 (auth/headers), ADR-0009 (fila), SPEC §11/§12.

## Objetivo

Fechar o sistema para produção: **proteger os endpoints**, dar **observabilidade** (logs estruturados
sem PII com correlation id), **tratamento global de erros** (cliente nunca vê stack; servidor loga o
suficiente para depurar) e **CI/CD** (pipeline obrigatório verde para merge + deploy declarativo).

## 1. Proteção de endpoints

- **Rate limit generalizado.** Além do login (Onda 6), as rotas de **mutação/custo** ganham rate limit
  por IP (`checkApiRateLimit(ip, bucket)`): Nexus `chat`/`confirm`/`stt`/`tts`, editor `landing/edit`/
  `landing/publish`, `nexus/autonomous/start`. Janela deslizante por bucket; **fail-open só no rate
  limit** (degrada com log; a auth continua sendo a barreira real).
- **Headers de segurança** já em toda resposta (middleware, Onda 6): HSTS, CSP por nonce,
  X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy. Mantidos.
- **Validação na fronteira** (Zod) em todo handler já existe; o hardening adiciona o **request id** e o
  **error boundary global** ao redor disso.

## 2. Observabilidade

- `web/lib/observability/logger.ts` — logger estruturado (JSON), **NO-PII por design**: uma allowlist
  de campos + `redact()` que remove e-mail/telefone/segredos antes de logar. Cada log carrega
  `request_id` (correlation id) e `level`.
- **Correlation id por request:** middleware Hono gera/propaga `x-request-id` (header de entrada ou
  novo UUID), expõe no contexto e devolve em `X-Request-Id` na resposta. Liga o log do erro ao
  identificador que o cliente recebe.
- **Runner:** a telemetria de agentes já vive em `agent_events` (`run_id`, `agent_job_id`, tipos
  start/step/decision/error/end — Onda 3) e as mutações em `operation_logs` (Ondas 2–9). Esta onda
  documenta o contrato e garante NO-PII (ver threat models).

## 3. Tratamento global de erros

- **Hono `app.onError`** — captura qualquer exceção não tratada: loga server-side (com `request_id` +
  mensagem truncada, sem PII) e responde um JSON **sanitizado** (`{ error: 'internal_error',
  request_id }`), **sem stack** nem detalhe interno. `app.notFound` → `404 { error: 'not_found' }`.
- **Next.js error boundaries:** `app/error.tsx` (erro de segmento), `app/global-error.tsx` (raiz) e
  `app/not-found.tsx` — UX consistente, sem vazar stack ao usuário.
- **GET `/api/health`** — liveness simples (`{ ok, ts }`), sem segredo/PII; alvo de cron/monitor.

## 4. CI/CD (GitHub Actions)

- **`ci.yml`** (PR + push): `npm ci` → `lint` → `typecheck` → `test` (com **coverage** e thresholds em
  `domain/application`/libs puras) → web `lint`/`typecheck`/`build` → **secret scan (gitleaks)**.
  **Obrigatório verde** (branch protection) para merge.
- **`deploy.yml`** (push em `main`, após CI): deploy do dashboard na **Vercel** e do runner no **Fly**.
  **Gated por secrets** (`VERCEL_TOKEN`, `FLY_API_TOKEN`); sem secret, o job é pulado (declarativo).
- **`.gitleaks.toml`** — config do scan (allowlist do `.env.example`, que é rastreado de propósito).
- **`vercel.json`** — crons declarativos (ping de health) + `outputDirectory`/headers do dashboard.

## Critérios de aceite (SPEC §12)

1. `cd web && npm run lint && typecheck && build && test` verdes; root `lint`/`typecheck`/`test` verdes.
2. CI roda lint+typecheck+test+secret scan e **bloqueia merge** se algo falhar.
3. Cobertura mínima em `domain/application` (libs puras) — CI falha abaixo do threshold.
4. `gitleaks` no diff: **sem segredos** (o `.env.example` é allowlistado; `.env.local` é gitignored).
5. Erro não tratado numa rota responde JSON sanitizado com `request_id` e loga server-side sem PII.

## Segurança

Threat models STRIDE: `docs/security/threats/web-dashboard.md` (superfície do dashboard) e
`docs/security/threats/flyio-runner.md` (runner headless). Princípio: o cliente nunca recebe stack/PII;
o servidor loga o bastante para correlacionar (request_id/run_id) **sem** PII.
