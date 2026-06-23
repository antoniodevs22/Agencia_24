# Threat model (STRIDE) — Worker de tracking `POST /e` (Onda 10)

- **Superfície:** endpoint público `https://track.example.com/e` (Cloudflare Worker).
- **Ativos:** `lp_events` (Supabase + D1), reputação dos pixels (CAPI/GA4/Ads), `SUPABASE_SECRET_KEY`.
- **Confiança:** o corpo da request é **hostil**; só o que o edge injeta (`CF-Connecting-IP`,
  `CF-IPCountry`) é confiável. Ver ADR-0021.

## S — Spoofing (falsificação de origem/identidade)

- **Ameaça:** site terceiro postando eventos como se fosse uma LP nossa.
- **Mitigação:** CORS por **sufixo de domínio** (`isAllowedOrigin`) exige `https://*.example.com`;
  origem fora → 403. Origem refletida, nunca `*`. *(testado)*
- **Resíduo:** Origin é falsificável fora do browser (curl). Aceito: o dado é NO-PII e idempotente;
  abuso volumétrico é contido pelo rate limit. Assinatura por LP fica para a fase de cofre.

## T — Tampering (adulteração)

- **Ameaça:** payload manipulado (tipos errados, campos extras, valores negativos).
- **Mitigação:** `buildLpEvent` valida `event_type` por allowlist, UTMs por allowlist, `value_cents`
  inteiro ≥0, `landing_page_id` por regex UUID; tudo fora disso é descartado. *(testado)*

## R — Repudiation (não-repúdio)

- **Ameaça:** evento duplicado/replay inflando métricas.
- **Mitigação:** **idempotência por `event_id`** (D1 `INSERT OR IGNORE`; Supabase
  `resolution=ignore-duplicates`). `created_at` registra a chegada. *(testado live)*

## I — Information disclosure (vazamento) — **risco central**

- **Ameaça:** PII (e-mail/telefone) parar em `lp_events`/logs; vazar `SUPABASE_SECRET_KEY`.
- **Mitigação:** **allowlist de saída** em `buildLpEvent` — e-mail/telefone viram `has_*` e são
  descartados; a linha só tem campos não-PII (o schema sequer tem colunas de PII). Segredo só via
  `wrangler secret put` (nunca no toml/git); erros logam no máximo 200 chars truncados, sem corpo.
  *(allowlist testada: serialização da linha não contém o e-mail/telefone enviados)*

## D — Denial of Service

- **Ameaça:** flood de requests estourando D1/Supabase/custo.
- **Mitigação:** **rate limit por IP** (KV, janela fixa, `CF-Connecting-IP`) → 429; Cloudflare absorve
  L3/L4. Fail-open só no rate limit (a validação NO-PII nunca é pulada). D1 é a gravação primária; o
  espelho Supabase é best-effort em `waitUntil` (não bloqueia a resposta). *(helpers testados)*
- **Resíduo:** IP rotativo/botnet contorna o rate limit por IP. Aceito para a Onda 10; reforço
  (Turnstile/assinatura por LP) em onda futura.

## E — Elevation of privilege

- **Ameaça:** usar o endpoint para escrever em outras tabelas / escapar da RLS.
- **Mitigação:** o Worker só faz `INSERT` em `lp_events` (query fixa parametrizada; sem SQL dinâmico);
  RLS deny-by-default em todas as tabelas, `service_role` restrito ao espelho. Sem eval de input.

## Pendências de operação (não-código)

- `wrangler secret put SUPABASE_URL/SUPABASE_SECRET_KEY`; criar D1/KV e preencher IDs no toml.
- Avaliar Turnstile/assinatura por LP contra spoofing de origem fora do browser (onda futura).
