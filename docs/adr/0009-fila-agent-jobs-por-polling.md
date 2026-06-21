# ADR-0009 — Fila `agent_jobs` por polling com claim atômico

- **Status:** Aceito
- **Data:** 2026-06-21
- **Onda:** 1 (consumida na Onda 3)

## Contexto

O dashboard precisa pedir trabalho ao runner (criar campanha, analisar, publicar LP), mas os planos
são **decoplados sem HTTP entre eles**. O runner não expõe porta pública. Precisamos de um canal de
trabalho assíncrono que seja: seguro sob concorrência (vários ticks/workers), idempotente (nunca
gastar dinheiro duas vezes), e observável.

## Decisão

Vamos usar uma tabela **`agent_jobs`** como fila, consumida por **polling** do runner, com **claim
atômico** via RPC `claim_agent_job(worker)` que faz `SELECT ... FOR UPDATE SKIP LOCKED` do job
`pending` mais antigo e o marca `claimed`. A função é `SECURITY DEFINER` com EXECUTE revogado de
anon/authenticated.

Idempotência é garantida por **índices únicos parciais**: no máximo **1 job ativo** (status em
`pending`/`claimed`/`running`) por `(client_id, kind)` e por `(landing_page_id, kind)`. Enfileirar
um trabalho já em andamento falha por unicidade — não cria duplicata.

Ciclo de status: `pending → claimed → running → completed | failed | cancelled`.

## Consequências

- **Mais fácil:** zero infraestrutura de mensageria; a fila é transacional junto com o resto do
  banco; `SKIP LOCKED` dá distribuição sem lock contention; a regra anti-duplicação é declarativa
  (um índice), não lógica de aplicação.
- **Mais difícil:** latência de polling (ordem de segundos/minuto) em vez de push — aceitável para
  a cadência da operação. O runner precisa de um lock local adicional (Onda 3) para não rodar dois
  ticks simultâneos na mesma máquina.
- **Risco:** um job que morre `running` sem trap ficaria preso. Mitigação: o poller (Onda 3) usa
  trap de crash para marcar `failed`; o índice parcial só conta status ativos, então um `failed`
  libera o slot.

## Alternativas consideradas

- **Webhook dashboard→runner** — viola o princípio de planos decoplados (exigiria HTTP público no
  runner, auth, retry próprio). Descartado.
- **QStash/fila externa** — adiciona um terceiro sistema e tira a fila da transação do banco;
  perde-se a idempotência declarativa por índice. Pode complementar como *scheduler* depois, não
  como canal de trabalho.
