# Spec — Tracking server-side (Cloudflare Worker) — SPEC-015 (Onda 10)

- **Status:** Implementado · validação live verde (espelho lp_events) · deploy Cloudflare pendente de operação
- **Onda:** 10
- **ADRs:** [0021](../adr/0021-tracking-server-side.md)
- **Threat model:** [tracking-worker (STRIDE)](../security/threats/tracking-worker-stride.md)

## Objetivo

Coletar eventos das landing pages num endpoint público (`POST /e`) e espelhá-los no Supabase
`lp_events` **sem PII**, com CORS por sufixo de domínio, rate limit por IP e fan-out best-effort para
CAPI/GA4/Google Ads.

## Escopo (entregáveis)

- **`worker/track/src/`:** `index.ts` (handler `/e`), `event.ts` (sanitização NO-PII — pura),
  `cors.ts` (CORS por sufixo — puro), `ratelimit.ts` (janela fixa — puro), `sinks.ts` (D1 + espelho
  Supabase), `fanout.ts` (CAPI/GA4/Google Ads, ponto de extensão), `types.ts` (shims de bindings).
- **`worker/track/wrangler.toml`:** rota `track.example.com`, `ALLOWED_ORIGIN_SUFFIX`, bindings D1
  (`TRACK_DB`) e KV (`RATE_KV`), `RATE_LIMIT_*`.
- **`worker/track/schema.sql`:** tabela D1 `lp_events` (espelho NO-PII ao edge).
- **`worker/track/package.json`:** scripts `dev`/`deploy`/`d1:init` (wrangler).
- **Testes:** `tests/worker-event.test.ts` (NO-PII), `tests/worker-cors.test.ts` (CORS + rate limit).

## Contratos

- **`lp_events` sem PII:** só `event_id`, `landing_page_id`, `event_type`, `utm_*`, `country`,
  `value_cents`, `currency`, `has_email`, `has_phone`. Garantia por **allowlist de saída** em
  `buildLpEvent` — e-mail/telefone viram flag e são descartados.
- **CORS por sufixo:** só `https://*.example.com` (+ apex); origem refletida, nunca `*`.
- **Rate limit por IP** (KV, janela fixa); **fail-open** só no rate limit.
- **Idempotência por `event_id`** (D1 `INSERT OR IGNORE`; Supabase `ignore-duplicates`).
- **Segredos** via `wrangler secret put` (nunca no toml); `NEXT_PUBLIC_*`/vars do toml não contêm
  segredo. Cookies/storage no client com prefixo neutro `lp_*`.
- **Ordem:** origem → rate limit → validação → persistência → fan-out (best-effort).

## Fluxo

```
LP (browser) --POST /e--> Worker
  OPTIONS → 204 (preflight CORS)
  origem inválida → 403 | rate-limit → 429 | json inválido/evento inválido → 400
  ok → buildLpEvent (NO-PII) → D1 INSERT OR IGNORE → 202
       ctx.waitUntil: espelho Supabase lp_events (REST service_role) + fan-out (best-effort)
dashboard (Onda 6) lê lp_events server-side.
```

## Critérios de aceite

- [x] `POST /e` valida origem (403 se fora do sufixo), grava `lp_events` e responde (202).
- [x] **Sem PII em `lp_events`** — e-mail/telefone viram só flags; allowlist de saída testada.
- [x] CORS por sufixo (apex + subdomínios https; bloqueia http e ataques de sufixo).
- [x] Rate limit por IP (janela fixa) com fail-open.
- [x] Idempotência por `event_id` (reenvio = no-op).
- [x] lint / typecheck / test verdes (13 testes novos).
- [ ] **Operação (fora do gate de código):** `wrangler` + token Cloudflare; criar D1/KV e preencher
      IDs no toml (placeholders); `wrangler secret put` dos segredos do Supabase; deploy real.

## Validação live (2026-06-23)

Réplica fiel do `mirrorToSupabase` (mesmos headers/Prefer, REST + service_role): 2 POSTs do mesmo
`event_id` → **1 linha** em `lp_events` (idempotência por `ignore-duplicates`), flags
`has_email`/`has_phone` corretas, payload `purchase/BR/19900` sem PII (schema não tem colunas de PII).
Limpeza ok. O handler HTTP em si exige `wrangler dev`/deploy (operação) — a lógica pura está coberta
por testes.
