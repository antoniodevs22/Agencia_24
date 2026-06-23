# ADR-0026 — Ativação revalidada em duas fases + campanha de vendas por reuso de vencedores

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 5

## Contexto

A ativação de uma campanha (`PAUSED → ACTIVE`) é a **única** operação da agência que gera **gasto
real** — e mutações de dinheiro/Meta devem **abortar por padrão na dúvida** (SPEC §11). Ao mesmo
tempo, a campanha de **vendas** (`OUTCOME_SALES`) deve aproveitar o aprendizado já pago: reusar os
criativos que efetivamente **venderam**, em vez de recomeçar do zero. A comunicação entre planos é só
via banco; a Meta só é tocada via MCP `mcp-meta-ads` (sem token em env); skills são headless.

## Decisão

### 1. Ativação em **duas fases** com o flip na Meta espremido entre elas

`scripts/activate-campaign.mjs` roda em duas fases, e a skill nunca chama a Meta sem GO:

- **`preflight`** — lê o banco e roda o guard PURO `scripts/lib/activation.mjs`
  (`evaluateActivation`), que revalida **identidade** (cliente correto, campanha do cliente, alvo
  esperado), **estado** (precisa estar `PAUSED`; idempotente: `ACTIVE` não reativa), **não-vazia**
  (≥1 ad set e ≥1 ad) e **teto de orçamento** (reusa `assertWithinBudgetCap`). Retorna
  `{ ok, reasons, targets }` e **sai com código 2 em NO-GO** — a skill deve parar e **não** tocar a
  Meta.
- **(Meta via MCP)** — só com GO, a skill liga os `targets` (campanha + ad sets + ads).
- **`commit`** — só depois do sucesso na Meta, **reexecuta o guard** (defesa em profundidade) e
  reespelha `status=ACTIVE` no banco + grava `operation_logs action=activate`.

O script **nunca** fala com a Meta (guarda o banco); a Meta é mutada apenas pela skill, via MCP.

### 2. Vendas por **reuso de criativos vencedores**

- `scripts/lib/top-creatives.mjs` (`rankCreativesByPurchases`, PURO) ranqueia criativos por **total
  de compras**, somando as compras de todos os ads de cada criativo; só entram criativos com ≥1
  compra (reusar vencedor real, não palpite). `scripts/select-top-creatives.mjs` alimenta o ranking
  lendo `funnel_events` (`level=ad`, `event_type=purchase`) das análises recentes e mapeando
  ad→criativo via embedding PostgREST.
- `scripts/persist-sales-campaign.mjs` grava a campanha `OUTCOME_SALES` **PAUSED**, **omitindo
  `destination_type`** (Meta v25), e **não cria criativos**: cada ad referencia um criativo **já
  existente** (resolvido por `meta_creative_id`); se algum reusado não existir, **aborta**.

## Consequências

- **Mais seguro:** a única operação que gasta dinheiro tem gate explícito, código de saída
  semântico (2 = NO-GO) e re-checagem no commit; campanha vazia ou fora do teto nunca liga.
- **Mais barato/eficaz:** vendas partem de criativos com compra comprovada (ROAS já observado).
- **Mais difícil:** a ativação exige orquestração de 3 passos (preflight → MCP → commit) na skill;
  a campanha de vendas depende de já existir dado de funil com compras.
- **Idempotência:** ativação não reativa `ACTIVE`; persistência por upsert em `meta_*_id`.

## Alternativas consideradas

- **Ativação em um passo (flip + grava junto):** sem separação, um erro de Meta deixaria o banco
  divergente e tornaria o "abortar na dúvida" implícito. Rejeitada.
- **Script chamando a Meta:** exigiria token Meta fora do MCP (proibido). Rejeitada.
- **Vendas recriando criativos:** desperdiça aprendizado pago e cria criativos órfãos. Rejeitada.
- **Selecionar vencedores por CTR/CPC:** north-star de vendas é **compra**; proxies enganam.
  Rejeitada em favor de ranquear por compras reais.
