# ADR-0004 — Schema de análise: analyses → snapshots / findings / funnel_events

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 1 (tabelas) / 4 (uso)

## Contexto

A agência precisa registrar o resultado de cada análise de performance de forma auditável e
consultável pelo dashboard, sem acoplar o formato a uma chamada específica da Meta. As tabelas
nasceram na Onda 1 (migration 0003), mas a decisão de modelagem foi formalizada agora, na Onda 4,
quando a primeira skill de análise (`funnel-analytics-...`) passou a gravá-las.

## Decisão

**Uma análise é um agregado append-only** com um cabeçalho e três coleções filhas:

- **`analyses`** (cabeçalho): `objective`, janela (`window_start/stop`, `compare_window`),
  `entities_analyzed`, `overall_verdict` (enum `analysis_verdict`), `summary`, `triggered_by`.
- **`metric_snapshots`** (1:N): métricas por entidade e `level` (campaign/ad_set/ad) — impressões,
  gasto, ctr, cpc, cpm, LPV, cplpv, results, custo por resultado, `rankings`, `raw`.
- **`analysis_findings`** (1:N): diagnóstico cruzando ≥2 métricas — `severity`, `diagnosis`,
  `evidence` (jsonb), `recommended_action`, `recommendation_type`, `confidence`, `is_significant`.
- **`funnel_events`** (1:N): o funil de conversão por entidade (ver ADR-0025).

**Append-only** (sem `updated_at`): cada execução cria uma nova `analyses`; histórico é a série
temporal. Filhas têm `on delete cascade` da `analyses`. **Dinheiro em centavos inteiros**; IDs da
Meta em `text`; `raw` guarda o payload bruto para reprocessar sem reconsultar a Meta.

## Consequências

- **Mais fácil:** o dashboard lê uma análise inteira por `analysis_id`; a série de `analyses` por
  cliente dá tendência; `raw` permite recomputar derivados sem nova chamada à Meta.
- **Mais difícil:** PostgREST não tem transação multi-tabela — uma falha no meio deixaria filhas
  órfãs. Mitigação: `analyses` é gravada primeiro e as filhas referenciam seu id; re-rodar cria uma
  análise nova (idempotência por recência, não por upsert) e a anterior parcial pode ser descartada.
- **Risco:** crescimento de `metric_snapshots`/`funnel_events`. Mitigação futura: retenção/rollup
  (fora do escopo da Onda 4).

## Alternativas consideradas

- **Tabela única desnormalizada por linha-métrica:** simples de inserir, péssima para o funil e para
  o diagnóstico (findings não são métricas). Rejeitada.
- **Upsert da última análise (mutável):** perderia o histórico/tendência — o valor da análise diária
  é justamente a série. Rejeitada.
