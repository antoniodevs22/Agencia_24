# ADR-0025 — Funil de conversão de 7 etapas com CVR por etapa

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 4

## Contexto

Diagnosticar performance exige enxergar **onde** o usuário cai no caminho até a compra — não basta o
custo por resultado. A Meta expõe contagens por evento (impressão, clique, LPV, view_content,
add_to_cart, initiate_checkout, purchase), mas cada campanha pode ter buracos diferentes no funil.

## Decisão

**Funil canônico de 7 etapas**, na ordem fixa do enum `funnel_event_type`:

```
1 impression → 2 link_click → 3 landing_page_view → 4 view_content
→ 5 add_to_cart → 6 initiate_checkout → 7 purchase
```

- Cada análise grava **exatamente 7 `funnel_events` por entidade** (`buildFunnelEvents` em
  `scripts/lib/funnel.mjs`), **mesmo com contagem ausente** (vira `null`) — funil incompleto é dado,
  não erro. É também o **critério de aceite** da Onda 4.
- **Dois CVRs por etapa:** `cvr_from_prev` (conversão da etapa anterior) e `cvr_from_top` (da
  impressão), ambos como fração 0–1 em `numeric(8,6)`; `null` quando o denominador é 0/ausente.
- **`cost_per_event_cents`** = gasto da entidade / contagem da etapa (centavos inteiros, arredondado);
  **`value_cents`** (receita) atribuída **só à etapa `purchase`** → base de ROAS.
- A lógica é **pura e sem I/O** (`safeRatio`/`buildFunnelEvents`), testada isoladamente (pirâmide de
  testes). A extração das contagens da Meta é **read-only** (skill via MCP; ver ADR-0024).

## Consequências

- **Mais fácil:** o dashboard desenha o funil e destaca a maior queda de CVR; o diagnóstico cruza CVR
  com custo (ex.: CVR LPV→purchase baixa + cplpv alto → fricção na landing).
- **Mais difícil:** nem todo objetivo gera todas as 7 etapas (tráfego raramente tem checkout). Aceito:
  etapas sem dado ficam `null` e não poluem o CVR.
- **Risco:** a Meta nomeia eventos de formas diferentes por pixel/CAPI. Mitigação: o mapeamento
  nome-da-Meta → etapa canônica vive na skill (camada de extração), não no schema.

## Alternativas consideradas

- **Funil de tamanho variável por campanha:** flexível, mas quebra comparação entre campanhas e o
  desenho do dashboard. Rejeitada em favor das 7 etapas fixas com `null`.
- **Só CVR do topo:** esconde a etapa exata da queda. Mantivemos ambos os CVRs.
