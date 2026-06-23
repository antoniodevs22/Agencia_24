# ADR-0021 — Tracking server-side via Cloudflare Worker (endpoint /e)

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 10

## Contexto

As landing pages precisam medir conversão (page_view → purchase) e alimentar otimização (Meta CAPI,
GA4, Google Ads) **sem** depender só de pixels client-side (bloqueados por ad-blockers/ITP) e **sem**
vazar PII. A coleta tem de viver numa superfície pública, barata e próxima do usuário, e espelhar no
Supabase (única fonte da verdade) respeitando RLS deny-by-default e a regra "comunicação só via banco".

## Decisão

**Um Cloudflare Worker dedicado** (`worker/track/`) expõe **um único endpoint `POST /e`**. Ordem de
processamento (Regra de Segurança: auth→autz→validação→lógica):

1. **Origem (CORS por sufixo de domínio):** só `https://*.example.com` (e o apex) — `isAllowedOrigin`
   reflete a origem permitida (nunca `*`); origem inválida → **403**. Preflight `OPTIONS` tratado.
2. **Rate limit por IP** (janela fixa em **KV**, `CF-Connecting-IP`): acima do teto → **429**.
   **Fail-open** só no rate limit (defesa em profundidade), nunca na validação.
3. **Validação + sanitização NO-PII** (`buildLpEvent`, lógica pura): `event_type` por allowlist,
   UTMs só da allowlist, país do edge (`CF-IPCountry`), value em centavos inteiros. **PII (e-mail/
   telefone) é detectada, vira flag `has_email`/`has_phone` e é DESCARTADA** — a linha de saída tem
   **allowlist de campos**, então PII não vaza por construção.
4. **Persistência:** **D1** (SQLite ao edge, `INSERT OR IGNORE` por `event_id`) como gravação
   primária; **espelho no Supabase `lp_events`** via REST + `service_role` (idempotente,
   `resolution=ignore-duplicates`), best-effort em `ctx.waitUntil`.
5. **Fan-out** CAPI/GA4/Google Ads: best-effort pós-resposta; **ponto de extensão** desativado até a
   fase de cofre de segredos por LP (sem token → no-op; evita vazar dados antes do hashing).

Segredos (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`) entram por `wrangler secret put`, **nunca** no
`wrangler.toml`. Lógica pura (`event`/`cors`/`ratelimit`) é testada isoladamente (pirâmide).

## Consequências

- **Mais fácil:** medição resiliente a bloqueadores; idempotência por `event_id` torna o reenvio
  seguro; dashboard lê `lp_events` como qualquer outra tabela; PII impossível por desenho.
- **Mais difícil:** dois armazenamentos (D1 + Supabase) a manter consistentes — mitigado por
  idempotência e pelo D1 ser a fonte primária (Supabase é espelho best-effort).
- **Operação:** exige `wrangler` + token Cloudflare + criar D1/KV e preencher os IDs no toml
  (placeholders por ora); fora do gate de código.

## Alternativas consideradas

- **Pixel só client-side:** perde eventos (ad-block/ITP) e expõe PII no browser. Rejeitada.
- **Escrever direto no Supabase do browser:** viola RLS deny-by-default e "browser nunca fala com o
  banco". Rejeitada.
- **Durable Object para rate limit:** mais preciso, mais caro/complexo; KV com janela fixa basta para
  o objetivo (anti-abuso, não cota exata). Pode evoluir depois.
