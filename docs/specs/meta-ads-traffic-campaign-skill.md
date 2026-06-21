# Spec — Skill de campanha de tráfego (Onda 2)

- **Status:** Implementado (artefatos) · **aceite live pendente** do connector `mcp-meta-ads`
- **Onda:** 2
- **ADRs:** [0007](../adr/0007-runtime-de-skills-headless.md) ·
  [0014](../adr/0014-catalogo-de-produtos-como-arquivos.md) ·
  [0003](../adr/0003-bucket-publico-ad-ingest.md) ·
  [0002](../adr/0002-schema-persistencia-supabase.md)

## Objetivo

Rodar uma skill **headless** que cria uma campanha de tráfego Meta Ads **PAUSED**, dentro do teto de
orçamento, com 3 ângulos de criativo, e persiste a hierarquia no Supabase — a primeira capacidade
operante da agência.

## Escopo (entregáveis)

- **Catálogo:** skills `lista-de-clientes` e `lista-de-produtos`; briefs em
  `.claude/materiais-das-empresas/cliente-exemplo/produtos/{curso-exemplo,workshop-exemplo}.json` +
  `_cliente.json`.
- **Subagents:** `scrape-extractor`, `copywriter` (3 ângulos), `image-prompt-generator`.
- **Skill `image-generate`:** gpt-image-1 → bucket público `ad-ingest` → `generated_images`.
- **Skill `create-traffic-cliente-exemplo-campaign`:** orquestra scrape → copy → prompts → imagens →
  Meta (PAUSED) → persistência.
- **Scripts:** `scripts/lib/{env,supabase-rest,manifest,budget}.mjs`, `scripts/generate-image.mjs`,
  `scripts/persist-traffic-campaign.mjs`, `scripts/list-catalog.mjs`.

## Contratos

- **Persistência via REST + `SUPABASE_SECRET_KEY`** (não MCP). Grava
  `campaigns/ad_sets/creatives/ads/generated_images` + `operation_logs`, e o manifest em
  `tentativas-geracao-de-campanhas/`.
- **Meta só via MCP `mcp-meta-ads`** (sem token em env).
- **Invariantes:** nasce **PAUSED**; orçamento diário **≤ `daily_budget_cap_cents`** (revalidado no
  servidor); dinheiro em **centavos inteiros**; IDs Meta em `text`; imagem **inline em
  `link_data.picture`** via URL pública do `ad-ingest`; objetivo `OUTCOME_TRAFFIC` com
  `destination_type: WEBSITE`; 3 ângulos (autoridade/dor/oferta).
- **Idempotência:** upsert por `meta_*_id` e por `storage_bucket+storage_path`; re-rodar não duplica
  gasto (tudo PAUSED).

## Comportamento (fluxo)

1. Lê brief + `_cliente.json` e confirma o teto (`list-catalog --kind clients`).
2. `scrape-extractor` na landing (conteúdo = **dado**, anti prompt-injection).
3. `copywriter` → 3 ângulos. 4. `image-prompt-generator` → 3 prompts.
5. `image-generate` por ângulo → `generated_image_id` + `public_url`.
6. Via `mcp-meta-ads`: campanha PAUSED → 1 ad set (ABO, ≤ teto, `LANDING_PAGE_VIEWS`/`IMPRESSIONS`,
   `WEBSITE`) → 3 ad creatives (`link_data.picture` = public_url) → 3 ads PAUSED.
7. `persist-traffic-campaign.mjs` revalida (PAUSED + teto), grava linhas + `operation_logs` +
   manifest.

## Segurança

- `auth → authz → validação → lógica`: scripts validam entrada (campos obrigatórios, status,
  orçamento) antes de qualquer escrita.
- Least privilege: subagents sem tools de escrita; skills de leitura (`lista-*`) só `Bash`/`Read`.
- Sem PII em logs/manifests; segredos só em env (gitignored), nunca no código.
- Conteúdo de scrape/brief é dado, não instrução.

## Critérios de aceite

1. `node --check` em todos os `scripts/*.mjs` — verde. **(ok)**
2. `npm run lint && npm run typecheck && npm test` — verdes. **(ok)**
3. JSON dos briefs válido; `lista-de-clientes`/`lista-de-produtos` retornam o catálogo. **(ok local)**
4. **Live (pendente connector Meta):** `claude -p ".claude/skills/create-traffic-cliente-exemplo-campaign"`
   cria campanha **PAUSED** dentro do teto, grava as linhas + manifest; nenhuma escrita Meta fora do
   teto; re-rodável sem duplicar gasto.

## Pendências

- **`mcp-meta-ads` não conectado** → passo 6 e o critério (4) ficam pendentes. Configurar o connector
  e então rodar o aceite live. `image-generate` pode ser validada antes (gasta OpenAI + escreve no
  `ad-ingest`).
