---
name: create-sales-cliente-exemplo-campaign
description: Cria uma campanha de VENDAS (OUTCOME_SALES) para o cliente-exemplo na Meta — SEMPRE PAUSED, dentro do teto, REUSANDO os criativos vencedores (mais compras). Use depois de já haver dados de funil com compras.
---

# create-sales-cliente-exemplo-campaign

Skill headless que cria **uma campanha de vendas PAUSED** (`OUTCOME_SALES`) para o `cliente-exemplo`,
**reusando os criativos que mais venderam**. **Nunca** liga a campanha (ativação é outra skill). Sem
`AskUserQuestion` (`--dangerously-skip-permissions`).

## Ferramentas necessárias

- `Bash` (scripts via REST) e o **MCP `mcp-meta-ads`** (única via para a Meta). Se o MCP não estiver
  conectado, **pare**: a criação real exige o connector.

## Invariantes (não negociáveis)

- **Campanha nasce PAUSED**; ad sets e ads também PAUSED.
- **Objetivo `OUTCOME_SALES`** com otimização para `PURCHASE` (pixel/dataset de PURCHASE do cliente).
- **OMITIR `destination_type`** no ad set (Meta v25) — o script recusa se vier preenchido.
- **Reuso de vencedores:** os ads referenciam **criativos já existentes** (mais compras), nunca novos
  criativos. O script aborta se algum `creative_meta_id` reusado não existir no banco.
- **Orçamento diário ≤ teto** do cliente (revalidado no servidor). Dinheiro em centavos.
- Persistência **via REST** (scripts), **nunca** via MCP do Supabase. Idempotente por `meta_*_id`.

## Fluxo

1. **Selecionar vencedores (read-only).** Ranqueia os criativos por compras a partir do funil:

   ```bash
   node --env-file=.env.local scripts/select-top-creatives.mjs --client cliente-exemplo --top 3
   ```

   Use o `top[]` retornado (`meta_creative_id`, `purchases`, `angle`). Se vier vazio (sem compras),
   **pare** e reporte: ainda não há vencedor para reusar (rode antes a análise de funil).

2. **Meta (via `mcp-meta-ads`), tudo PAUSED:**
   - Crie a **campanha** `OUTCOME_SALES`, `status: PAUSED`, `special_ad_categories: []`.
   - Crie **1 ad set** (ABO): `daily_budget` ≤ teto, `optimization_goal: OFFSITE_CONVERSIONS`/
     `promoted_object` com o pixel + `custom_event_type: PURCHASE`, `billing_event: IMPRESSIONS`,
     **sem `destination_type`**, `status: PAUSED`. Targeting BR/pt-BR.
   - Crie **N ads** (`status: PAUSED`) **reusando** os `meta_creative_id` vencedores (não crie
     criativos novos).

3. **Persistir + manifest.** Monte o spec abaixo e rode:

   ```bash
   echo '<SPEC_JSON>' | node --env-file=.env.local scripts/persist-sales-campaign.mjs
   ```

   O script revalida (PAUSED + OUTCOME_SALES + teto + destination_type omitido), resolve os criativos
   reusados (todos devem existir), grava `campaigns/ad_sets/ads` (upsert), `operation_logs` e o manifest.

## Formato do `<SPEC_JSON>`

```json
{
  "client_slug": "cliente-exemplo",
  "campaign": {
    "meta_campaign_id": "1200...",
    "name": "Vendas | curso-exemplo | <data>",
    "objective": "OUTCOME_SALES",
    "budget_mode": "ABO",
    "daily_budget_cents": null,
    "status": "PAUSED",
    "special_ad_categories": [],
    "raw_spec": {}
  },
  "ad_sets": [
    {
      "key": "as1",
      "meta_ad_set_id": "1200...",
      "name": "BR | Compradores | PURCHASE",
      "optimization_goal": "OFFSITE_CONVERSIONS",
      "billing_event": "IMPRESSIONS",
      "targeting": { "geo_locations": { "countries": ["BR"] } },
      "daily_budget_cents": 5000,
      "advantage_audience": true,
      "advantage_placements": true,
      "raw_spec": { "promoted_object": { "custom_event_type": "PURCHASE" } }
    }
  ],
  "ads": [
    { "meta_ad_id": "1200...", "ad_set_key": "as1", "creative_meta_id": "1200...", "name": "Ad | vencedor 1", "effective_status": "PAUSED" }
  ]
}
```

Os `creative_meta_id` dos ads vêm do `top[].meta_creative_id` da etapa 1. **Não** envie
`destination_type`. `daily_budget_cents` fica no ad set (ABO) e ≤ teto.

## Saída

Reporte: id da campanha (interno + `meta_campaign_id`), quantos criativos foram reusados, nº de ad
sets/ads, caminho do manifest, e confirme **PAUSED** + **OUTCOME_SALES**. Se algo falhar na Meta, não
persista linhas órfãs: corrija e re-rode (idempotente).
