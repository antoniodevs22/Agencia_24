# Spec — Ativação + campanha de vendas (Onda 5)

- **Status:** Implementado · validação live verde (caminho de escrita: preflight/commit + persist-sales) · mutação real na Meta pendente de cliente real com conta vinculada e método de pagamento
- **Onda:** 5
- **ADRs:** [0026](../adr/0026-ativacao-revalidada-e-vendas-por-reuso.md) ·
  [0007](../adr/0007-runtime-de-skills-headless.md) ·
  [0002](../adr/0002-schema-persistencia-supabase.md)

## Objetivo

Colocar uma campanha **no ar** (gasto real, com revalidação e abort-by-default) e criar uma campanha
de **vendas** (`OUTCOME_SALES`) **reusando os criativos vencedores** (mais compras). A ativação é a
única operação da agência que gera gasto real.

## Escopo (entregáveis)

- **Skill `activate-campaign-cliente-exemplo`** (kind `activate`): orquestra preflight → ligar na
  Meta (MCP) → commit. Só liga o que passa em **todas** as validações.
- **Skill `create-sales-cliente-exemplo-campaign`** (kind `create_sales`): cria campanha
  `OUTCOME_SALES` PAUSED reusando os `meta_creative_id` vencedores, **omitindo `destination_type`**.
- **Libs puras (testáveis):** `scripts/lib/activation.mjs` (`evaluateActivation` — guard GO/NO-GO) e
  `scripts/lib/top-creatives.mjs` (`rankCreativesByPurchases` — reuso por compras).
- **Scripts (REST):** `scripts/activate-campaign.mjs` (`--phase preflight|commit`),
  `scripts/select-top-creatives.mjs` (funil→ads→creatives → top-N), `scripts/persist-sales-campaign.mjs`.
- **Cliente REST:** `updateRows()` (PATCH com filtro obrigatório) em `scripts/lib/supabase-rest.mjs`.
- **Nexus:** allowlist ganha os intents `activate` (exige `meta_campaign_id`) e `create_sales`; o
  alvo de campanha trafega pelo token de confirmação assinado (charset numérico, nunca texto livre).

## Contratos (invariantes)

### Ativação
- **Ordem:** `preflight` (lê banco, guard, sai 2 em NO-GO) → ligar na Meta via MCP → `commit`
  (reexecuta o guard, espelha `ACTIVE`, loga `operation_logs action=activate`). Nunca pular o preflight.
- **Guard (`evaluateActivation`):** cliente correto e dono da campanha; campanha **PAUSED** (idempotente:
  `ACTIVE` não reativa) e com `meta_campaign_id`; **≥1 ad set e ≥1 ad**; soma de orçamentos diários ≤
  teto do cliente. Qualquer falha ⇒ **NO-GO** e a Meta não é tocada.
- O script **nunca** chama a Meta (sem token Meta em env). A Meta é mutada só pela skill, via MCP.

### Vendas
- Campanha **PAUSED**, `objective = OUTCOME_SALES`, otimização para **PURCHASE** (pixel/dataset do
  cliente). **`destination_type` omitido** (Meta v25) — o persist recusa se vier preenchido.
- **Reuso:** ads referenciam criativos **já existentes** (resolvidos por `meta_creative_id`); reusado
  inexistente ⇒ aborta. **Não cria criativos novos.**
- Orçamento diário ≤ teto (revalidado no servidor). Dinheiro em centavos. Idempotente por `meta_*_id`.

## Critérios de aceite

- Ativação só liga o que passou em todas as validações e grava `operation_logs action=activate`;
  preflight retorna NO-GO (exit 2) quando qualquer invariante falha. ✅ (validado live no DB)
- Vendas cria entidades **PAUSED** reusando criativos existentes, `OUTCOME_SALES`, sem
  `destination_type`. ✅ (validado live no DB)
- lint/typecheck/test verdes. ✅

## Segurança (SPEC §11)

- Mutação de dinheiro/Meta **aborta por padrão na dúvida**; ativação tem gate explícito + re-checagem
  no commit (defesa em profundidade).
- Persistência via **REST + `service_role`** (nunca MCP no headless); `updateRows` exige filtro
  (nunca UPDATE total). Charset restrito em `--client`/`--campaign` e nos args do Nexus.
- Sem PII em logs/manifests.

## Notas de aceite live

O connector `mcp-meta-ads` foi **confirmado live** (leitura `ads_get_ad_accounts`). A **mutação real**
na Meta (criar/ativar) não foi exercida porque: o cliente `cliente-exemplo` é placeholder
(`ad_account_id` NULL); nenhuma conta acessível tem método de pagamento; a conta nomeada não está
MCP-enabled. O **caminho de escrita no banco** (preflight/commit + persist-sales) foi validado live
contra o Supabase remoto com dados sintéticos, como nas Ondas 2/4/10. A mutação real pertence ao
onboarding de um cliente real (fora do template).
