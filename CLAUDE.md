# CLAUDE.md — Agência de tráfego Meta Ads operada por IAs

> Guia para o Claude Code trabalhar neste repositório. A fonte da verdade do
> **o quê** está em `SPEC-000-build-from-scratch.md`; este arquivo cobre o **como**.

## O que é este projeto

Uma agência de tráfego **Meta Ads 100% operada por IAs**, 24/7: cria campanhas,
analisa o funil de performance, gera/publica landing pages, supervisionada por um
operador humano via dashboard com assistente de voz (**Nexus**).

Três planos **decoplados — comunicação só via banco** (nenhum webhook/inbound entre eles):

1. **Dashboard (Vercel / Next.js 15 + Nexus)** — request/response; enfileira em `agent_jobs`.
2. **Runner headless (Fly.io)** — supercronic + fila por polling; roda skills em
   `claude -p --dangerously-skip-permissions`. Sem HTTP público.
3. **Supabase Postgres** — única fonte da verdade e único canal. + Cloudflare (Pages/Worker/DNS).

Princípio: dashboard escreve job → runner claima (atômico, `FOR UPDATE SKIP LOCKED`),
executa, grava resultado → dashboard lê. Idempotência + locks garantem segurança sob concorrência.

## Layout do repositório

```
.claude/{skills,agents,hooks,rules}   # skills/subagents/hooks do Claude Code + regras
.claude/materiais-das-empresas/<cliente>/   # logo, fotos, refs, produtos/<slug>.json
web/                  # dashboard Next.js (Vercel) + Nexus
packages/lp-render/   # @template/lp-render (render de landing page compartilhado)
landing-pages/_template/   # template Next.js static-export clonado por LP
worker/track/         # Cloudflare Worker de tracking server-side
scripts/              # runner: poll-agent-jobs.sh, run-skill.sh, emit-from-stream.py, ...
supabase/migrations/  # schema (fonte da verdade do DB)
docs/{adr,specs,how-to,reference,tutorials,explanation,security/threats,templates}/
types/                # ambient declarations compartilhadas
```

Dependências apontam pra dentro: `presentation → application → domain`;
`infrastructure` implementa interfaces do domínio.

## Workflow de construção (ondas)

**Leia `NOTES.md` (raiz) no início de cada sessão/onda** — é o registro vivo de estado, decisões,
descobertas e pendências, mantido entre ondas e através de `/compact`. **Atualize-o ao fim de cada onda.**

Construa **uma onda por vez**, em ordem (SPEC §8). Antes de cada onda: escreva/atualize
`docs/specs/<feature>.md` e um ADR (`docs/adr/`) quando houver decisão estrutural.
Só avance quando os **critérios de aceite** da onda passarem. **Um commit atômico por onda**
(Conventional Commits). O plano executável vive em `~/.claude/plans/` (gerado no /plan).

## Comandos

```bash
npm run lint        # ESLint (flat config, typescript-eslint)
npm run typecheck   # tsc --noEmit estrito
npm test            # Vitest (passWithNoTests por ora)
npm run format      # Prettier --write
```

(`web/` ganha seus próprios scripts de build/dev na Onda 6.)

## Regras (leia antes de codar)

- `.claude/rules/security.md` — Security by Design (auth→authz→validação→lógica, RLS, segredos).
- `.claude/rules/testing.md` — pirâmide de testes; bug fix começa por teste que reproduz.
- `.claude/rules/code-style.md` — TS estrito, inglês no código, commits atômicos, edits mínimos.

## Convenções não-óbvias (gotchas)

- **Skills são headless-safe:** sem `AskUserQuestion`; rodam com `--dangerously-skip-permissions`;
  persistem via **REST + `SUPABASE_SECRET_KEY`** (NÃO via MCP do Supabase no headless).
- **Meta apenas via MCP `mcp-meta-ads`** — nunca há token Meta em env.
- **Campanha sempre nasce PAUSED**, dentro de `daily_budget_cap_cents`; imagem inline em
  `link_data.picture`; em OUTCOME_SALES **omitir `destination_type`**; a Meta busca a imagem do
  criativo num bucket **público** (`ad-ingest`).
- **Dinheiro sempre em inteiro de centavos.** IDs externos da Meta em `text`.
- **RLS deny-by-default em todas as tabelas** (sem policies; só `service_role` acessa).
- **Nunca PII em logs nem em `lp_events`.**
- **Placeholders do template** (trocar depois): `cliente-exemplo`, `curso-exemplo`/
  `workshop-exemplo`, **Nexus**, **Acme**, **example.com**, **@template**, app Fly **meta-ads-agents**.
