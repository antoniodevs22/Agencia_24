# NOTES.md — Registro vivo de implementação

> **Propósito.** Memória persistente do projeto **entre as ondas** e **através de `/compact`**.
> Capta estado atual, decisões tomadas (com o porquê), descobertas e pendências.
> **Leia este arquivo no início de cada sessão/onda** e **atualize-o ao final de cada onda.**
>
> **Onde mora cada coisa:**
> - **O quê** (a planta): `SPEC-000-build-from-scratch.md`
> - **Como** (convenções do repo): `CLAUDE.md` + `.claude/rules/*`
> - **Plano executável das 12 ondas:** `~/.claude/plans/lively-dreaming-crystal.md`
> - **Estado / decisões / descobertas:** *este arquivo*
>
> **Segurança:** este arquivo é versionado — **NUNCA** colar segredos aqui (valores de chaves,
> tokens, connection strings). Referencie só *quais* serviços estão providos, não os valores.

_Última atualização: 2026-06-21 — fim da Onda 0._

---

## 1. Status do projeto

Projeto **greenfield**: agência de tráfego Meta Ads 100% operada por IAs (ver SPEC-000 §1).

| Onda | Tema | Status |
|---|---|---|
| 0 | Fundações do repositório | ✅ **Concluída** — commit `a3da76c` |
| 1 | Camada de dados (Supabase) | ⬜ **Próxima** |
| 2 | Runtime de skills + 1ª skill (tráfego) | ⬜ |
| 3 | Runner Fly.io (cron + fila) | ⬜ |
| 4 | Analytics (funil + resumo diário) | ⬜ |
| 5 | Ativação + campanha de vendas | ⬜ |
| 6 | Dashboard (Vercel) + auth | ⬜ |
| 7 | Assistente de voz Nexus | ⬜ |
| 8 | Sistema de landing pages | ⬜ |
| 9 | Editor de landing + modo autônomo | ⬜ |
| 10 | Tracking server-side (Cloudflare Worker) | ⬜ |
| 11 | Hardening, observabilidade & CI/CD | ⬜ |

**Modo de trabalho:** uma onda por sessão; commit atômico por onda (Conventional Commits);
só avança com critérios de aceite verdes.

---

## 2. Decisões do usuário (valem para todo o ciclo)

1. **Escopo:** construir as **12 ondas**, **uma por sessão** (plano completo já escrito).
2. **Placeholders do template mantidos** (trocar por valores reais só depois):
   `cliente-exemplo` · produtos `curso-exemplo`/`workshop-exemplo` · assistente **Nexus** ·
   agência **Acme** · domínio **example.com** · npm scope **@template** · app Fly **meta-ads-agents**.
3. **`.env.local`:** gerenciado pelo usuário (preenche as credenciais manualmente).

---

## 3. Ambiente de desenvolvimento (verificado)

- **OS:** Windows 11 · **Shell:** PowerShell (primário) + Git Bash (para `.sh`).
- **Node** v22.19.0 · **npm** 10.9.3 · **git** 2.51.0.
- **Docker** 29.1.3 ✅ (necessário para o stack local do Supabase na Onda 1).
- ⚠️ **Supabase CLI** — **não instalado** (necessário na Onda 1).
- ⚠️ **flyctl** — não instalado (necessário na Onda 3).
- ⚠️ **wrangler** — não instalado globalmente (virá como devDep em `worker/`/`landing-pages` nas Ondas 8/10).
- **Nota cross-platform:** scripts `.sh` rodam via Git Bash localmente, mas no runner são **Linux**.
  Por isso `.gitattributes` força **LF** — não reverter.

---

## 4. Decisões técnicas tomadas (com o porquê)

### Onda 0 — fundações
- **Monorepo npm workspaces:** `web`, `packages/*`, `worker/*`. Raiz é `private`, `type: module`.
- **TypeScript estrito** (`tsconfig.base.json`): `strict` + `noUncheckedIndexedAccess` +
  `exactOptionalPropertyTypes`, `noPropertyAccessFromIndexSignature`, `verbatimModuleSyntax`,
  `isolatedModules`, `moduleResolution: Bundler`. **Porquê:** exigência transversal (SPEC §11);
  pegar erros cedo.
- **`web/` excluído do `tsconfig.json` raiz.** **Porquê:** Next.js (Onda 6) trará seu próprio
  tsconfig/config; evitar conflito de `moduleResolution`/JSX no typecheck raiz.
- **`types/global.d.ts`:** placeholder que dá ao `tsc` ao menos uma entrada **e** documenta as
  env keys para autocomplete. **Validação de env em runtime é por Zod em `web/lib/env.ts` (Onda 6)** —
  o `.d.ts` é só conveniência de tipo, não validação.
- **ESLint 9 flat config** (`eslint.config.mjs`) + `typescript-eslint` + `eslint-config-prettier`.
  `no-explicit-any` como **warn** (não error) para não travar protótipos; `no-unused-vars` ignora `_`.
- **Vitest 4** (não 2). **Porquê:** a cadeia `vitest@2 → vite → esbuild` trazia 5 vulnerabilidades
  (1 crítica de leitura de arquivo via Vitest UI). Como **ainda não há testes**, o major bump teve
  **custo zero** e zerou o audit (`found 0 vulnerabilities`). `passWithNoTests` mantém o `test` verde.
- **`.gitignore`:** ignora `.env.local`, `.env*.local`, `venv/`, build outputs,
  `tentativas-geracao-de-campanhas/` (manifests de skill). **`.env.example` é exceção (rastreado).**
- **`.gitattributes`:** `* text=auto eol=lf` + `.sh`/`.cjs` sempre LF.

---

## 5. Estado das credenciais (`.env.local`) — *sem valores aqui*

> Só o **status** de provisão. Valores ficam apenas no `.env.local` (gitignored).

| Serviço | Status | Onda que precisa |
|---|---|---|
| **Supabase** (URL, secret, publishable) | ✅ preenchido | 1+ |
| **Upstash Redis** (URL, token) | ✅ preenchido | 6 |
| Anthropic `CLAUDE_API_KEY` | ⬜ vazio | 2 (skills) |
| OpenAI `OPENAI_API_KEY` | ⬜ vazio | 2 (imagem) / 7 (STT) |
| Upstash QStash | ⬜ vazio (opcional) | — |
| Cloudflare (token, account, Turnstile) | ⬜ vazio | 8/10 |
| ElevenLabs / Picovoice | ⬜ vazio | 7 |
| Resend / Telegram | ⬜ vazio (opcional) | 4/9 |
| `DASHBOARD_PASSWORD` / `AUTH_SECRET` | ⬜ a gerar | 6 |
| **Meta** | via MCP `mcp-meta-ads` (sem env) | 2 |

---

## 6. ⚠️ Pendências e problemas conhecidos (resolver antes da onda indicada)

1. **`DATABASE_URL` está incorreto (bloqueador da Onda 1).** Hoje aponta para a **URL do projeto**
   (`https://…supabase.co`), mas deve ser a **connection string Postgres** (`postgresql://…`).
   Pegar em **Supabase → Project Settings → Database → Connection string (URI)**. Preferir o
   **pooler** (porta 6543) para apps serverless; conexão direta (5432) serve para migrations.
   O `SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_URL` (que são a URL do projeto) estão corretos — o engano
   é só no `DATABASE_URL`.
2. **Instalar Supabase CLI** antes da Onda 1 (`npm i -g supabase` ou via scoop/binary). Docker já está ok.
3. **Gerar `AUTH_SECRET` e `DASHBOARD_PASSWORD`** (hash SHA-256) antes da Onda 6 — comandos no `.env.example`.
4. **OAuth do Claude Code no runner** (Onda 3) é persistido em **volume Fly**, não em env.
5. **flyctl / wrangler** a instalar nas Ondas 3 / 8-10.

---

## 7. Gotchas críticos do SPEC (lembrar em TODA onda)

- **Skills são headless-safe:** sem `AskUserQuestion`; `--dangerously-skip-permissions`;
  persistência via **REST + `SUPABASE_SECRET_KEY`** (NÃO via MCP do Supabase no headless);
  manifest JSON em `tentativas-geracao-de-campanhas/<stamp>-<tipo>.json`; `operation_logs` por mutação.
- **Meta só via MCP `mcp-meta-ads`** — nunca há token Meta em env.
- **Campanha sempre nasce PAUSED**, dentro de `daily_budget_cap_cents`; imagem **inline em
  `link_data.picture`**; em **OUTCOME_SALES omitir `destination_type`**; a Meta busca a imagem do
  criativo num **bucket público** (`ad-ingest`); Advantage+ = omitir placements/publisher_platforms.
- **Dinheiro sempre em inteiro de centavos**; IDs externos da Meta em `text`; todo upsert guarda
  `raw_spec jsonb`.
- **RLS deny-by-default em todas as tabelas** (sem policies; só `service_role`).
- **Nunca PII em logs nem em `lp_events`** (só flags `has_email`/`has_phone`, utm_*, country, value).
- **Comunicação entre planos só via banco** (`agent_jobs`); claim atômico `FOR UPDATE SKIP LOCKED`;
  dedup por índice único parcial (≤1 job ativo por `(client_id,kind)` e `(landing_page_id,kind)`).

---

## 8. Próxima onda — Onda 1 (camada de dados)

**Pré-requisitos:** corrigir `DATABASE_URL` (item 6.1) e instalar Supabase CLI (item 6.2).

**Entregar:** todo o schema §6 como migrations versionadas (ordem cronológica); RLS habilitado
deny-by-default em tudo; trigger `set_updated_at()`; RPCs `claim_agent_job`/`claim_autonomous_watch`
(SECURITY DEFINER, `FOR UPDATE SKIP LOCKED`, EXECUTE revogado de anon/authenticated); buckets de
storage (`creatives` priv, `nexus-review` priv, `landing-assets` pub, `ad-ingest` pub); seed
`cliente-exemplo`. ADRs 0002/0004 (persistência/análise), 0003 (bucket ingest), 0009 (fila), 0016 (products).

**Aceite:** `supabase db reset` aplica limpo; `select` ok como `service_role` e falha como anon;
`claim_agent_job` claima atômico; seed presente.

**Decisão pendente p/ início da Onda 1:** rodar o stack **local** do Supabase (`supabase init` +
`supabase db reset`, usa Docker) — recomendado para dev/testes — vs. aplicar migrations direto no
projeto remoto. Default sugerido: **local** (Docker já disponível), com o remoto recebendo as
migrations depois.

---

## 9. Log de mudanças deste arquivo

- **2026-06-21** — Criado ao fim da Onda 0. Registrado estado, decisões da Onda 0, gaps de CLI,
  e o bug do `DATABASE_URL` no `.env.local`.
