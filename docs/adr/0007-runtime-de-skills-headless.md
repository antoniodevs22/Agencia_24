# ADR-0007 — Runtime de skills headless: REST + scripts + subagents

- **Status:** Aceito
- **Data:** 2026-06-21
- **Onda:** 2

## Contexto

As skills da agência rodam no runner Fly via `claude -p --dangerously-skip-permissions` — **sem
humano no loop**. Elas precisam: ler catálogo, gerar copy/imagem, criar entidades na Meta e
**persistir no Supabase**. Três tensões: (1) headless não pode usar `AskUserQuestion`; (2) o MCP do
Supabase é interativo/dev e não deve ser dependência de produção das skills; (3) operações que
mexem em dinheiro/Meta têm de ser idempotentes e auditáveis.

## Decisão

**Skills são markdown de orquestração** (`.claude/skills/<nome>/SKILL.md`) que chamam **scripts
Node ESM determinísticos** (`scripts/*.mjs`) para qualquer I/O com efeito colateral. Contratos:

- **Persistência via REST + `SUPABASE_SECRET_KEY`** (`scripts/lib/supabase-rest.mjs`), **nunca** via
  MCP do Supabase no headless. A `service_role` ignora a RLS deny-by-default — é o único caminho de
  escrita.
- **Idempotência** por `upsert` em chaves naturais (`meta_*_id`, `storage_bucket+storage_path`) e
  pela regra de "nasce PAUSED": re-rodar não duplica gasto.
- **Manifest JSON por execução** em `tentativas-geracao-de-campanhas/<stamp>-<tipo>.json`
  (gitignored) + **`operation_logs` por mutação** — trilha auditável.
- **Revalidação no servidor** dos limites (teto de orçamento, status PAUSED) dentro dos scripts —
  nunca confiar no que a skill montou.
- **Subagents** (`.claude/agents/*.md`) para tarefas cognitivas isoláveis (scrape, copy, prompt de
  imagem), com **conteúdo tratado como dado** (anti prompt-injection) e **least privilege** (sem
  tools de escrita).
- **Env** carregada por `scripts/lib/env.mjs` (usa `process.loadEnvFile` nativo no local; no runner
  vem de `fly secrets`). Sem dependências de runtime além do Node 22 (fetch/URL nativos).

## Consequências

- **Mais fácil:** lógica com efeito colateral fica testável e versionada em scripts (não em prosa);
  o mesmo script roda local (`--env-file=.env.local`) e no runner; trocar de skill não reescreve a
  camada de persistência.
- **Mais difícil:** a skill precisa montar um JSON no formato esperado pelo script — contrato
  explícito documentado no SKILL.md. Há duas fronteiras (skill→script, script→REST) a manter em dia.
- **Risco:** PostgREST não dá transação multi-tabela; uma falha no meio pode deixar linhas parciais.
  Mitigação: tudo nasce PAUSED (sem gasto), os upserts são idempotentes e a ordem é
  campanha→ad_set→creative→ad; re-rodar reconcilia.

## Alternativas consideradas

- **Skill faz tudo "agentically" (sem scripts):** mais simples de escrever, mas frágil para upload
  base64, idempotência e validação de limites — inaceitável para dinheiro/Meta.
- **MCP do Supabase nas skills:** acopla produção a um servidor interativo e a um fluxo de auth que
  não existe no headless. Mantido só para dev (ver NOTES §9).
- **ORM/cliente pesado (supabase-js):** dependência e build extra no runner; o REST cru com `fetch`
  cobre insert/upsert/rpc/storage com custo zero de dependência.
