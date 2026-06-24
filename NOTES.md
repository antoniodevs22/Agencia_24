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

_Atualização: 2026-06-24 (**pós-ondas — primeiro deploy de PRODUÇÃO do dashboard na Vercel**, fora do
ciclo de ondas; pedido do operador). **Deploy real concluído e funcional** em `agencia-24.vercel.app`
(projeto Vercel `agencia-24`, org `antoniodevs22s-projects`, via Vercel CLI). **3 bugs de produção
diagnosticados e corrigidos:** (1) **tela preta** ("pisca o login e fica preto") — `/login` era
**prerender estático** (`○`), gerado no build sem nonce; o middleware injeta uma **CSP por nonce nova a
cada request** → os scripts inline de hidratação do Next ficavam **sem nonce e bloqueados pela CSP**
(HTML estático pinta o login → hidratação quebra → preto). Fix: `export const dynamic = 'force-dynamic'`
em `web/app/login/page.tsx` (as páginas `(dashboard)` já eram `ƒ` dinâmicas; só o login estava estático).
Confirmado em prod: nonce do header **== nonce do HTML**, 17 scripts com nonce, `X-Vercel-Cache: MISS`.
(2) **`DASHBOARD_PASSWORD` no formato errado** — `lib/auth.ts` compara o **hash SHA-256** da senha
digitada com o valor guardado; eu havia gravado o texto puro → `timingSafeEqual` reprova por tamanho
(64 vs 9) → login sempre 401. Regravado como **hash SHA-256** na env da Vercel (valor não vai aqui).
(3) **env de produção quase vazia** — só tinha `DASHBOARD_PASSWORD`/`AUTH_SECRET`; faltavam
`SUPABASE_URL`/`SUPABASE_SECRET_KEY` (obrigatórios em `getEnv()`), então `verifyPassword` → `getEnv()`
**lançava** → **500** no login. Subi à Vercel **só o conjunto que o dashboard de fato lê** (schemas de
`lib/env.ts`): Supabase (url/secret), `CLAUDE_API_KEY`, `NEXUS_MODEL`/`NEXUS_REVIEW_MODEL`, Upstash
(url/token), `OPENAI_API_KEY`, ElevenLabs (key/voice). **Deixados de fora de propósito:**
`CLOUDFLARE_TURNSTILE_SECRET_KEY` (o `route.ts` exige token Turnstile válido **se** a secret existir, mas
o `login-form.tsx` nunca envia token → ligaria um 401 permanente no login) e os segredos do
**runner/Worker** (Cloudflare/QStash/Resend/`DATABASE_URL`/Picovoice — vão via `fly secrets`/Cloudflare;
o `web/` não os referencia). **Bloqueio de plano resolvido:** `web/vercel.json` tinha cron `0 * * * *`
(horário), proibido no plano **Hobby** (só cron diário) → alterado para `0 0 * * *` (decisão do
operador). **Verificação E2E em produção:** senha certa → **200 + cookie**; senha errada → **401**;
`/api/me` com cookie → `{authed:true}`; home `/` autenticada → **200** dinâmica, nonce ok, sem erro.
**⚠️ Pendências:** as mudanças de código (`web/app/login/page.tsx`, `web/vercel.json`) **estão em
produção mas NÃO commitadas** (o deploy via Vercel CLI usou o working tree, não um push git); recomendado
**rotacionar** `DASHBOARD_PASSWORD` (senha fraca) e `AUTH_SECRET` (foi exposto em chat). Isso fecha parte
das pendências de **operação** das Ondas 6/11 (deploy Vercel + gerar `DASHBOARD_PASSWORD`/`AUTH_SECRET`)._

_Atualização: 2026-06-24 (**Onda 11 — Hardening, observabilidade & CI/CD — construída e mergeada** inline,
`wave/11-hardening-cicd`). **Proteção de endpoints:** rate limit generalizado `checkRateLimit`/
`checkApiRateLimit` por bucket (Nexus chat/confirm/stt/tts, editor edit/publish, autônomo start;
fail-open só no rate limit) + headers de segurança já existentes. **Observabilidade:** logger
estruturado NO-PII `web/lib/observability/logger.ts` (`redact`/`redactString`/`resolveRequestId`);
**correlation id** por request (middleware Hono `x-request-id` → `X-Request-Id`). **Erro global:**
`app.onError` (resposta sanitizada `{error,request_id}` sem stack) + `app.notFound`; error boundaries do
Next (`error.tsx`/`global-error.tsx`/`not-found.tsx`); `GET /api/health` público. **CI/CD:**
`.github/workflows/ci.yml` (lint+typecheck+test:coverage+web build+gitleaks) e `deploy.yml` (Vercel+Fly
gated por secrets, auto-skip); `.gitleaks.toml`; `web/vercel.json` (cron de health). **Coverage** v8
escopado às libs puras com threshold 80/70 (real 95–97%). `NEXUS_REVIEW_MODEL` adicionado ao schema de
env. ADR-0022/0023 + spec `hardening-observability-cicd` + threat models `web-dashboard`/`flyio-runner`.
lint/typecheck (raiz+web), `next build` (9 rotas), **87 testes** (+5) e coverage verdes; **smoke test
HTTP** do build (`/api/health` 200 + `X-Request-Id` gerado/reusado, 401 sanitizado em rota desconhecida,
headers de segurança presentes). **As 12 ondas (0–11) estão concluídas.**_

_Atualização: 2026-06-24 (retomada pós-reset — sync da Onda 5 ao Obsidian (nota já tinha a seção; **grafo
RAG via graphify atualizado para 1423/1350/148**) e **Onda 9 (Editor de LP + modo autônomo) construída e
mergeada** inline, `wave/9-editor-autonomous`). **Editor de LP:** núcleo PURO `@template/lp-render/edit.ts`
(`fieldShape`/`coerceFieldValue`/`applyEdit`/`reconcile*` — validação por seção contra as 17 seções,
imutável); `update()` no cliente REST do web; service `landing.ts` (get/list/updateSectionFields/
markDraftStatus); aplicação `lib/api/landing-pages.ts` (Zod + edit-path); rotas Hono `POST /api/landing/
{edit,publish}`; UI `components/landing/LandingEditor.tsx` (client) + página `(dashboard)/landing-pages/
[id]`. **Modo autônomo:** máquina de fases PURA `scripts/lib/watch-phases.mjs` (`advanceWatch` — 
watching→reviewing→notifying→done, ≤1 narração/tick, idempotente por milestone); tick `scripts/
autonomous-watch-tick.mjs`; skill `autonomous-watch-tick`; poller `scripts/poll-autonomous-watches.sh`
(claim_autonomous_watch, ~90s); `screenshot-page.cjs` (Playwright **SSRF-guard `*.example.com`**);
`send-email.cjs` (Resend, degrada p/ log); web `lib/nexus/{autonomous-mode,review-frame,live-review}.ts`
+ rotas `POST /api/nexus/autonomous/start` e `GET .../narrations` + `useNarrations` (browser faz poll e
fala). `@template/lp-render` virou dep do web (+ `transpilePackages`). ADR-0019/0020 + SPEC-012/013/014 +
2 threat models STRIDE. lint/typecheck (raiz+web), `next build` (9 rotas) e **82 testes** (+22) verdes;
**validação live (remoto):** EDIT em landing_page_sections (v2), publish dedup, e o tick real avançou
watching→done com **4 narrações** (status/status/opinion/system), idempotência e no-op em done; cleanup
cascade. **Restam: Onda 11 (CI/CD).**_

_Atualização: 2026-06-23 (retomada — **Onda 5 Ativação+Vendas concluída**, `wave/5-activation-sales`):
o connector **`mcp-meta-ads` foi confirmado live** (leitura `ads_get_ad_accounts`). Construídas as skills
`activate-campaign-cliente-exemplo` (kind `activate`, duas fases preflight/commit, guard que aborta na
dúvida) e `create-sales-cliente-exemplo-campaign` (kind `create_sales`, OUTCOME_SALES, omite
destination_type, reusa criativos vencedores por compras). Libs puras `activation.mjs`/`top-creatives.mjs`
(+13 testes → **60**), scripts `activate-campaign.mjs`/`select-top-creatives.mjs`/`persist-sales-campaign.mjs`,
`updateRows()` no cliente REST, allowlist do Nexus ganhou `activate`/`create_sales` (alvo de campanha
trafega pelo token assinado, charset numérico). ADR-0026 + spec. lint/typecheck/(build web)/test verdes;
**validação live do caminho de escrita** contra o remoto (preflight=GO→commit=ACTIVE + operation_log
action=activate; re-preflight em ACTIVE=NO-GO exit 2; persist-sales OUTCOME_SALES PAUSED destination_type=null
reusando o vencedor; cleanup cascade). **Mutação real na Meta NÃO exercida** (cliente placeholder sem conta
vinculada; nenhuma conta com método de pagamento; conta nomeada não MCP-enabled) — pertence ao onboarding
de cliente real. **Restam: Onda 9 (editor LP + autônomo) e Onda 11 (CI/CD).**_

_Atualização: 2026-06-23 (retomada pós-renovação do plano) — **Onda 4 (Analytics) construída inline e
pronta para merge** (`wave/4-analytics`): funil de 7 etapas + resumo diário, libs puras testadas,
2 skills read-only, 2 crons, ADRs 0004/0024/0025 + spec; lint/typecheck/test verdes (22) + validação
live do caminho de escrita. Em seguida **Onda 10 (Tracking Worker) construída e mergeada**
(`wave/10-tracking`): Worker `POST /e` NO-PII + CORS por sufixo + rate limit + D1/espelho Supabase +
ADR-0021 + threat model STRIDE; 35 testes verdes + validação live do espelho. **Descoberta
importante:** a premissa de "3 lanes paralelas (4/7/10) com sub-agentes prontos para merge" **não se
confirmou** — só existiam `master` e `wave/7-nexus` (vazia, == master); não havia `wave/4`/`wave/10`,
worktrees extras nem sub-agentes. Plano renovado adotou **sequencial inline 4 → 10 → 7** (decisão do
usuário). Por fim **Onda 7 (Nexus) construída e mergeada** (`wave/7-nexus`): chat loop com tools de
leitura diretas + escrita só via fila com confirmação em dois turnos (token assinado), allowlist
slug→skill, anti-injection, voz degradável; 47 testes + validação live da fila + loop por stubs
(aceite LLM real adiado por falta de créditos de API). **Batch {4, 10, 7} concluído.**_

_Histórico anterior: 2026-06-23 — **Batch {3, 6, 8} concluído e mergeado em master**, sequencialmente, inline:
Onda 3 Runner (`d64173c`), Onda 6 Dashboard (`7d9ffe3`), Onda 8 Landing pages (`074603e`). Cada onda
teve spec/ADR antes do código, lint/typecheck/(build)/test verdes e **validação live** contra o
Supabase remoto. **Descoberta:** o batch paralelo em worktrees da sessão anterior foi abortado pelo
limite **antes de qualquer commit** — branches estavam vazias (== master), `wave/8` nunca existiu;
worktree órfã removida. **Próximas:** 4/5 (analytics/ativação — aceite precisa do `mcp-meta-ads`),
7 (Nexus, depende da 6 ✅), 9 (depende de 6 ✅ + 8 ✅), 10 (tracking), 11 (CI/CD). Pré-reqs de operação
pendentes: `flyctl`/`wrangler`/token Cloudflare, `DASHBOARD_PASSWORD`/`AUTH_SECRET`, connector Meta._

_Histórico anterior: 2026-06-21 — Onda 2 **construída** (artefatos prontos e validados estaticamente): briefs, 3 subagents, 4 skills, scripts de runtime REST + imagem, spec + ADRs 0007/0014. lint/typecheck/test verdes; REST validado live contra o remoto (`list-catalog --kind clients` leu o seed). **Aceite live PENDENTE** do connector `mcp-meta-ads` (criar campanha PAUSED). Commit da onda segurado até o aceite live verde._

---

## 1. Status do projeto

Projeto **greenfield**: agência de tráfego Meta Ads 100% operada por IAs (ver SPEC-000 §1).

| Onda | Tema | Status |
|---|---|---|
| 0 | Fundações do repositório | ✅ **Concluída** — commit `a3da76c` |
| 1 | Camada de dados (Supabase) | ✅ **Concluída** — 6 migrations, `db reset` local + `db push` remoto |
| 2 | Runtime de skills + 1ª skill (tráfego) | 🚧 **Construída** — artefatos prontos; aceite live pendente do connector `mcp-meta-ads` |
| 3 | Runner Fly.io (cron + fila) | ✅ **Concluída** — commit `d64173c` (merge em master) |
| 4 | Analytics (funil + resumo diário) | ✅ **Concluída** — `wave/4-analytics` (merge em master); aceite Meta live pendente |
| 5 | Ativação + campanha de vendas | ✅ **Concluída** — `wave/5-activation-sales`; connector Meta confirmado live, mutação real pendente de cliente real |
| 6 | Dashboard (Vercel) + auth | ✅ **Concluída** — commit `7d9ffe3` (merge em master) |
| 7 | Assistente de voz Nexus | ✅ **Concluída** — `wave/7-nexus` (merge em master); voz real + aceite LLM live pendentes |
| 8 | Sistema de landing pages | ✅ **Concluída** — commit `074603e` (merge em master) |
| 9 | Editor de landing + modo autônomo | ✅ **Concluída** — `wave/9-editor-autonomous`; gates verdes + validação live do caminho de escrita |
| 10 | Tracking server-side (Cloudflare Worker) | ✅ **Concluída** — `wave/10-tracking` (merge em master); deploy Cloudflare pendente |
| 11 | Hardening, observabilidade & CI/CD | ✅ **Concluída** — `wave/11-hardening-cicd`; gates verdes + smoke test HTTP do hardening |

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
- **Supabase CLI** v2.107.0 ✅ instalado (`npm i -g supabase`); stack local valida via `supabase db reset`.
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
| Anthropic `CLAUDE_API_KEY` | ✅ preenchido | 2 (skills) |
| OpenAI `OPENAI_API_KEY` | ✅ preenchido | 2 (imagem) / 7 (STT) |
| Upstash QStash | ⬜ vazio (opcional) | — |
| Cloudflare (token, account, Turnstile) | ⬜ vazio | 8/10 |
| ElevenLabs / Picovoice | ⬜ vazio | 7 |
| Resend / Telegram | ⬜ vazio (opcional) | 4/9 |
| `DASHBOARD_PASSWORD` / `AUTH_SECRET` | ✅ gerados e **setados na Vercel prod** (hash SHA-256 / ≥32B) — rotacionar | 6 |
| **Meta** | via MCP `mcp-meta-ads` (sem env) | 2 |

---

## 6. ⚠️ Pendências e problemas conhecidos (resolver antes da onda indicada)

1. ✅ **`DATABASE_URL` corrigido.** Agora é a connection string Postgres do **pooler**
   (`postgresql://postgres.<ref>:***@aws-1-sa-east-1.pooler.supabase.com:5432/postgres`).
   Resolvido — não é mais bloqueador da Onda 1.
2. ✅ **Supabase CLI instalado** (v2.107.0) e validado com `supabase db reset`. Docker ok.
3. ✅ **`AUTH_SECRET` e `DASHBOARD_PASSWORD` gerados** (hash SHA-256) e **setados na Vercel produção** no
   deploy de 2026-06-24. ⚠️ Senha fraca + `AUTH_SECRET` exposto em chat → **rotacionar**.
4. **OAuth do Claude Code no runner** (Onda 3) é persistido em **volume Fly**, não em env.
5. **flyctl / wrangler** a instalar nas Ondas 3 / 8-10.
6. ✅ **`.mcp.json` versionado no commit da Onda 1** (decisão do usuário). Servidor **Supabase MCP**
   (`https://mcp.supabase.com/mcp?project_ref=<ref>`, scope `project`) **autenticado** —
   `claude mcp list` mostra `supabase ... ✔ Connected`. Conteúdo é **não-segredo** (só `project_ref`).
   **Uso só dev/interativo**; skills headless usam REST + `SUPABASE_SECRET_KEY`, **nunca** o MCP
   (gotcha §7). `supabase/agent-skills` (npx): **fora por ora** (evitar colisão com os skills próprios).
7. ✅ **`mcp-meta-ads` CONECTADO** (confirmado live na Onda 5 via `ads_get_ad_accounts`). O token da
   Meta vive **dentro do connector**, nunca em env. ⚠️ Para **mutação real** ainda falta um cliente
   real com `ad_account_id` vinculado, conta **MCP-enabled** e **método de pagamento** (as contas
   acessíveis hoje não têm pagamento; `cliente-exemplo` é placeholder). Aceite live de criar/ativar
   campanha real segue pendente desse onboarding — o caminho de escrita no banco já está validado.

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

## 8. Ondas — entregue e próxima

### ✅ Onda 1 (camada de dados) — concluída
**6 migrations** em `supabase/migrations/` (ordem cronológica): enums/helpers → conta+hierarquia
Meta → analytics+landing → fila/autônomo/auditoria → RPCs+buckets → seed. **20 tabelas**, todas com
RLS deny-by-default (20/20), trigger `set_updated_at()` nas mutáveis, RPCs
`claim_agent_job`/`claim_autonomous_watch` (SECURITY DEFINER, `FOR UPDATE SKIP LOCKED`, EXECUTE só
`service_role`), 4 buckets (`creatives`/`nexus-review` priv, `landing-assets`/`ad-ingest` pub), seed
`cliente-exemplo`. Docs: `docs/specs/meta-ads-persistence-schema.md` + ADRs 0002/0003/0009/0016.
**Validação local (Docker):** `supabase db reset` limpo; RLS bloqueia anon (`permission denied`);
RPC bloqueada p/ anon; claim atômico (2º claim = null); índice único parcial rejeita 2º job ativo;
seed presente. **ADR 0004 (schema de análise)** ficou para a Onda 4 (tabelas já criadas aqui).
> ✅ **Remoto sincronizado** (`lhkbddcaujjbamikrefj`): `supabase db push --db-url "$DATABASE_URL"`
> (não-interativo; `supabase link` exigiria token de acesso pessoal `sbp_…` que não está no `.env.local`).
> Verificado no remoto via MCP: `schema_migrations`=6, 20 tabelas, RLS 20/20, 0 policies, seed presente,
> `has_function_privilege('anon', claim_agent_job)`=false / `service_role`=true, 2 buckets pub + 2 priv.
> `get_advisors(security)` → só 20 INFO `rls_enabled_no_policy` (= deny-by-default intencional; não é falha).

### 🚧 Onda 2 (runtime de skills + 1ª skill de tráfego) — construída, aceite live pendente
**Entregue:** briefs `cliente-exemplo` (`_cliente.json` + `produtos/{curso,workshop}-exemplo.json`);
subagents `scrape-extractor`/`copywriter`/`image-prompt-generator` (conteúdo = dado, anti-injection;
sem tools de escrita); skills `lista-de-clientes`, `lista-de-produtos`, `image-generate`,
`create-traffic-cliente-exemplo-campaign`; scripts `scripts/lib/{env,supabase-rest,manifest,budget}.mjs`,
`generate-image.mjs`, `persist-traffic-campaign.mjs`, `list-catalog.mjs`. Spec
`docs/specs/meta-ads-traffic-campaign-skill.md` + ADRs **0007** (runtime headless REST) e **0014**
(catálogo como arquivos). ESLint ganhou bloco p/ `.mjs`/`.js` (globals Node).
**Validado:** `node --check` em todos os `.mjs`; lint/typecheck/test verdes (4 testes — guarda de
orçamento `budget.mjs`); **REST live** contra o remoto (`list-catalog --kind clients` leu o seed via
service_role); briefs JSON válidos; `list-catalog --kind products` lista os 2 produtos.
**Contratos honrados:** persistência via REST (não MCP); campanha nasce PAUSED ≤ teto (revalidado no
servidor por `budget.mjs`); imagem inline em `link_data.picture` via bucket público `ad-ingest`;
3 ângulos; idempotência por upsert em `meta_*_id`.
> ⚠️ **Aceite live PENDENTE:** criar a campanha PAUSED exige o connector **`mcp-meta-ads`** (não
> conectado — ver §6.7). `image-generate` também ainda não rodou live (gasta OpenAI + escreve no
> `ad-ingest`). **Commit da Onda 2 segurado** até o aceite live verde (regra: só avança com aceite).
> _(Nota 2026-06-23: a Onda 2 acabou commitada em `140507a` — o `master` já a contém.)_

### ✅ Onda 3 (runner Fly.io — cron + fila) — concluída (`d64173c`)
**Entregue:** `Dockerfile` (node:22 + Claude Code CLI + supercronic + wrangler + tsx + jq + Playwright),
`fly.toml` (app `meta-ads-agents`/gru, volume `/root/.claude` p/ OAuth, **sem `http_service`**),
`crontab` (poll 1/min + skills recorrentes), `scripts/poll-agent-jobs.sh` (lock `mkdir` →
`claim_agent_job` → patch `running` → `run-skill` → `completed`/`failed`, **trap** marca `failed` em
crash), `scripts/run-skill.sh` (valida skill on-disk + charset dos args, `claude -p … stream-json`,
`tee` de log, `PIPESTATUS` p/ exit code real), `scripts/lib/runner-rest.sh` (curl REST/RPC),
`scripts/emit-from-stream.py` + `.claude/hooks/emit-agent-event.py` (telemetria best-effort em
`agent_events`, sem PII). Spec `docs/specs/flyio-cron-campaign-runner.md` + **ADR-0001**.
**Validado:** `bash -n`/`py_compile` verdes; lint/typecheck/test verdes; **validação live** contra o
remoto (insere→`claim_agent_job`→`completed`→`agent_events` start/end; índice único parcial barra
duplicado; cleanup). Mapeamento do stream testado (`start→decision→step→end`, `error` no fail).
> ⚠️ **Fora do gate de código (operação real):** build da imagem Docker + deploy no Fly (precisa
> `flyctl`/Docker, ainda não instalados — §3/§6.5) e invocar `claude -p` de fato (precisa do connector
> `mcp-meta-ads`, §6.7). O **registro do hook** em `.claude/settings.json → hooks` é passo de operação
> (o arquivo do hook está pronto; snippet na spec).

### ✅ Onda 4 (analytics — funil + resumo diário) — concluída (`wave/4-analytics`)
**Entregue:** libs PURAS testáveis `scripts/lib/funnel.mjs` (`buildFunnelEvents`/`safeRatio` — 7
etapas, `cvr_from_prev`/`cvr_from_top`, custo/evento, receita só em `purchase`),
`scripts/lib/daily-summary.mjs` (`aggregateAnalyses`/`utcDateString`), `scripts/lib/verdict.mjs`
(enums de fronteira). Scripts `persist-analysis.mjs` (1 `analyses` + N snapshots + N findings + **7
funnel_events/entidade** + operation_log + manifest; sem upsert — append-only) e
`persist-daily-summary.mjs` (upsert `daily_summaries` por `(client_id, summary_date)`; agrega as
análises do dia; **Telegram opcional com fallback log-only**). Skills
`funnel-analytics-cliente-exemplo-campaign` (Meta **read-only** via MCP; allowed-tools sem writes) e
`daily-summary-cliente-exemplo`. Crons no `crontab` (08:00 análise, 08:30 resumo). Spec
`meta-ads-funnel-analytics.md` + **ADR-0004** (schema de análise, antes adiado da Onda 1) +
**ADR-0024** (análise diária de todas as campanhas) + **ADR-0025** (funil de 7 etapas).
**Validado:** `node --check` em todos os `.mjs`; lint/typecheck/test verdes (**+10 testes**: funil +
agregação → 22 no total); **validação live** contra o remoto: `persist-analysis` gravou 1 análise +
1 snapshot + 1 finding + 7 funnel_events (cadeia CVR conferida: LPV 150/180=0.833, purchase
8/12=0.667); `persist-daily-summary` agregou o dia e fez upsert; cascade limpou as filhas ao remover
a análise de teste.
> ⚠️ **Aceite Meta live PENDENTE:** a leitura real de insights exige o connector **`mcp-meta-ads`**
> (não conectado — §6.7). O **caminho de escrita** (DB) já foi validado live com spec sintético; os
> scripts **não tocam a Meta**, então a persistência é independente do connector.

### ✅ Onda 10 (tracking server-side — Cloudflare Worker) — concluída (`wave/10-tracking`)
**Entregue:** `worker/track/` (workspace `@template/track`) — Worker com **endpoint único `POST /e`**.
`src/event.ts` (sanitização **NO-PII** pura: allowlist de saída → e-mail/telefone viram
`has_email`/`has_phone` e são **descartados**; `event_type`/UTMs por allowlist; value em centavos),
`src/cors.ts` (CORS por **sufixo de domínio** `*.example.com`, reflete origem, nunca `*`),
`src/ratelimit.ts` (janela fixa por IP em KV, fail-open só no rate limit), `src/sinks.ts` (D1
`INSERT OR IGNORE` + espelho Supabase `lp_events` via REST+service_role, idempotente por `event_id`),
`src/fanout.ts` (CAPI/GA4/Google Ads — ponto de extensão, no-op até cofre de segredos),
`src/types.ts` (shims mínimos de bindings CF — evita depender de `@cloudflare/workers-types` no
typecheck raiz `types:["node"]`). `wrangler.toml` (`track.example.com`, `ALLOWED_ORIGIN_SUFFIX`,
bindings `TRACK_DB`/`RATE_KV`), `schema.sql` (D1). Spec `tracking-server-side.md` + **ADR-0021** +
**threat model STRIDE** (`docs/security/threats/tracking-worker-stride.md`).
**Validado:** lint/typecheck/test verdes (**+13 testes** → 35 no total: NO-PII por allowlist, CORS por
sufixo incl. ataques de sufixo, rate limit/janela). **Validação live:** réplica fiel do
`mirrorToSupabase` (REST+service_role) — 2 POSTs do mesmo `event_id` → 1 linha em `lp_events`
(idempotência), flags corretas, sem PII; cleanup ok.
> ⚠️ **Imports sem extensão** (convenção do monorepo, moduleResolution Bundler). `noPropertyAccess
> FromIndexSignature` exige acesso por colchetes em `Record<string,unknown>` (gotcha do `event.ts`).
> ⚠️ **Fora do gate de código (operação):** `wrangler` + token Cloudflare; criar D1/KV e preencher os
> IDs no toml (placeholders); `wrangler secret put` dos segredos do Supabase; deploy real do Worker.

### ✅ Onda 7 (assistente de voz Nexus) — concluída (`wave/7-nexus`)
**Entregue (núcleo seguro + voz degradável — decisão do usuário):** `web/lib/nexus/` —
`skills.ts` (**allowlist server-side intent→slug** + charset de args; texto livre NUNCA vira skill),
`confirm.ts` (**token de confirmação assinado** HS256/AUTH_SECRET — dois turnos, sem `confirm=true`
livre), `prompt.ts` (anti-injection), `anthropic.ts` (Messages API via fetch cru, sem SDK),
`tools.ts` (leitura direta via services / `propose_action` = só proposta), `loop.ts` (orquestração
**pura por injeção** — testável por stubs), `chat.ts` (fiação real), `memory.ts` (sanitização de
histórico), `stt.ts`/`tts.ts` (OpenAI Whisper / ElevenLabs — **opcionais, degradam p/ texto**).
`components/nexus/` (NexusWidget + useVoice c/ VAD auto-stop + Visualizer + `vad.ts` puro). Endpoints
Hono `POST /api/nexus/{chat,confirm,stt,tts}` + `GET /nexus/narrations` (gate de sessão). Widget no
layout `(dashboard)`. `getNexusEnv()` lazy (separado do dashboard). Spec `nexus-voice-assistant.md`
(SPEC-016) + **ADR-0018**.
**Modelo:** `NEXUS_MODEL` default **`claude-sonnet-4-6`** (decisão SPEC §10: latência p/ voz),
configurável por env.
**Validado:** lint/typecheck verdes (raiz + `web/`); **`next build` verde** (8 rotas); testes verdes
(**47 no total, +9**: allowlist, sanitização, VAD, contrato do loop por stubs). **Live (remoto):**
ação `create_traffic` confirmada → `agent_jobs` pending (skill/kind/args corretos) → `claim_agent_job`
reivindica (claimed); índice único parcial barra duplicado; cleanup.
> ⚠️ **Aceite LLM live MOCKADO:** o usuário está sem créditos na API Anthropic — o teste dinâmico do
> chat loop foi substituído por **stubs** (contrato: leitura round-trip, propose→confirmação, escrita
> nunca executa, tool desconhecida recusada). Rodar o LLM de verdade fica pendente de créditos.
> ⚠️ **Voz real / wake-word / screen-vision fora do gate de código:** STT/TTS exigem chaves
> (ElevenLabs/Picovoice vazias) + browser; Picovoice/visão ficaram fora desta onda (ponto de extensão).
> ⚠️ **Refactor:** o loop foi extraído para `loop.ts` (puro, injeção de deps) para ser testável sem
> `server-only`/rede — `import type` de módulos server-only é apagado em runtime.

### ✅ Onda 5 (ativação + campanha de vendas) — concluída (`wave/5-activation-sales`)
**Entregue:** libs PURAS `scripts/lib/activation.mjs` (`evaluateActivation` — guard GO/NO-GO que
revalida identidade/PAUSED/não-vazia/teto e **aborta na dúvida**) e `scripts/lib/top-creatives.mjs`
(`rankCreativesByPurchases` — reuso por compras). Scripts `activate-campaign.mjs` (**duas fases**:
`preflight` lê o banco e sai **exit 2** em NO-GO; `commit` reexecuta o guard, espelha `ACTIVE` e loga
`operation_logs action=activate`), `select-top-creatives.mjs` (funil→ads→creatives via embedding
PostgREST) e `persist-sales-campaign.mjs` (`OUTCOME_SALES` PAUSED, **omite destination_type**, reusa
criativos existentes — aborta se reusado inexistente). `updateRows()` (PATCH com filtro obrigatório)
em `supabase-rest.mjs`. Skills `activate-campaign-cliente-exemplo` e
`create-sales-cliente-exemplo-campaign`. Allowlist do Nexus (`web/lib/nexus/skills.ts`) ganhou os
intents `activate` (**exige `meta_campaign_id`**, charset numérico) e `create_sales`; o alvo trafega
pelos claims do token de confirmação assinado (chat/confirm/route). Spec
`meta-ads-activation-and-sales.md` + **ADR-0026**.
**Validado:** `node --check` em todos os `.mjs`; lint/typecheck verdes (raiz + web); `next build`
verde; testes **60** (+13: activation 7, top-creatives 4, nexus 2). **Validação live (remoto):**
preflight=GO→commit reespelhou ACTIVE (campaign+ad_set+ad) + 1 operation_log `activate`; re-preflight
na campanha ACTIVE = NO-GO `exit 2`; `select-top-creatives` ranqueou o vencedor (7 compras, angle de
raw_spec); `persist-sales` gravou `OUTCOME_SALES` PAUSED com `destination_type=null` reusando o
criativo vencedor; cleanup cascade limpou tudo.
> ⚠️ **Connector Meta confirmado live** (`ads_get_ad_accounts`), mas **mutação real não exercida**:
> `cliente-exemplo` é placeholder (`ad_account_id` NULL); nenhuma conta acessível tem método de
> pagamento; a conta nomeada (`779609484512045`) está `is_ads_mcp_enabled=false`. A criação/ativação
> real na Meta pertence ao onboarding de um cliente real (fora do template). Caminho de escrita no
> banco já validado live com dados sintéticos.

### ✅ Onda 6 (dashboard Vercel + auth) — concluída (`7d9ffe3`)
**Entregue:** workspace `web/` (Next.js 15 App Router, React 19, Tailwind 4). `middleware.ts`
(gate de sessão JWT + **CSP por nonce** setada na request p/ o Next injetar nos próprios scripts +
HSTS/X-Frame-Options/X-Content-Type-Options/Referrer-Policy). `lib/auth.ts` (SHA-256 Web Crypto em
tempo constante + JWT HS256 jose, cookie `httpOnly`/`Secure`/`SameSite=Lax`). `lib/env.ts` (Zod
**lazy** — build passa sem segredos). `lib/supabase.ts` + `lib/services/*` (leituras tipadas
server-side via service_role: clients/campaigns/analyses/funnel/landing; `enqueueJob` só insere em
`agent_jobs` — base p/ Nexus). `lib/ratelimit.ts` (Upstash, fail-open só no rate limit). Páginas:
login + grupo `(dashboard)` overview/analyses/funnel/landing-pages/clients/[slug] (force-dynamic).
API **Hono** em `app/api/[[...route]]/route.ts` (login/logout/me). Spec `web-dashboard-nexus.md` +
ADR-0005/0006. ESLint flat próprio do `web/`; **raiz passou a ignorar `web/**`**.
**Validado:** `cd web` → `npm run lint` + `typecheck` + `build` **verdes** (build gera as 8 rotas,
páginas de dados como `ƒ Dynamic`, middleware 52.9 kB). Validação live das mecânicas: overview lê o
seed `Cliente Exemplo` via service_role; auth SHA-256 confere (correto sim / errado não), JWT faz
round-trip e rejeita assinatura adulterada.
> ⚠️ **Pré-requisito de operação:** `DASHBOARD_PASSWORD` (hash SHA-256) e `AUTH_SECRET` (≥32 bytes)
> estão **vazios** no `.env.local` (§5/§6.3) — gerar antes de subir o servidor/Vercel. `next.config`
> fixa `outputFileTracingRoot` na raiz do repo (há outro lockfile no `$HOME`).

### ✅ Onda 8 (sistema de landing pages) — concluída (`074603e`)
**Entregue:** `packages/lp-render` (`@template/lp-render`, **zero-dependência**): tipos
ContentDoc/Theme/Settings, catálogo de **17 seções** (`SECTIONS`), serializer `serializeContentDoc`/
`deserializeLandingPage` (**round-trip lossless testado**), libs `utm`/`consent`/`checkout`/`affiliate`
(sem PII, cookie `lp_*`). `landing-pages/_template` (Next.js **static export** que lê `content/*`
gerados — `next build` verde). Subagents `landing-page-architect` (estrutura) + `lp-copywriter` (copy).
Skills `create-landing-page-cliente-exemplo` (rascunho `noindex` no Supabase + enfileira
`landing_publish`) e `publish-landing-page-cliente-exemplo` (serializa do banco → build em cópia
isolada → `wrangler deploy` → status). Scripts `persist-landing-page.mjs`, `serialize-landing-page.ts`
(tsx), `publish-landing-page.sh`, `update-landing-status.mjs`. Spec `landing-page-generation.md` +
ADR-0012/0013/0015/0017.
**Validado:** lint/typecheck/test verdes (8 testes novos, incl. round-trip); `next build` do `_template`
verde (static export → `out/`); **validação live**: `persist` gravou rascunho `noindex` + 3 seções +
enfileirou `landing_publish`; `serialize` (tsx + lp-render) reconstruiu o ContentDoc do banco e gerou
`content-spec.json`/`messages/pt.json`/`theme.css`; cleanup ok (cascade removeu seções + job).
> ⚠️ **Gotcha descoberto:** rodar `npm install` no `_template` **dentro do monorepo** faz o npm
> injetar uma dep `file:../..` (detecta o root como workspace). Por isso o lockfile do template é
> **gitignored** e o publish builda numa **cópia em `mktemp` fora do repo**.
> ⚠️ **Fora do gate de código:** deploy real no Cloudflare Pages (precisa `wrangler` + token, §5/§6).

### ✅ Onda 9 (editor de LP + modo autônomo do Nexus) — concluída (`wave/9-editor-autonomous`)
**Editor de LP (SPEC-012, ADR-0015):** núcleo PURO `packages/lp-render/src/edit.ts` (`fieldShape`,
`coerceFieldValue`, `applyEdit` imutável, `reconcileSection`/`reconcileContentDoc`, `isSectionType`,
`InvalidEditError`) — toda edição é validada **por seção** contra `SECTIONS` (campo precisa pertencer a
`text∪list∪config`; valor precisa casar a forma; na dúvida recusa). `web/lib/supabase.ts` ganhou
`update()` (PATCH, exige filtro). `web/lib/services/landing.ts` (+`getLandingPageById`/`listSections`/
`updateSectionFields`/`markDraftStatus`); aplicação `web/lib/api/landing-pages.ts` (Zod + edit-path +
enqueue publish idempotente); rotas Hono `POST /api/landing/{edit,publish}`; UI client
`web/components/landing/LandingEditor.tsx` + página `(dashboard)/landing-pages/[id]` (+ link "editar"
na lista). **Modo autônomo (SPEC-013/014, ADR-0019/0020):** máquina de fases PURA
`scripts/lib/watch-phases.mjs` (`advanceWatch(watch, observed)` → `{phase, milestone, narration?}`;
`watching→reviewing→notifying→done` +`failed`; **≤1 narração/tick**, idempotente por
`last_narrated_milestone`); casca de I/O `scripts/autonomous-watch-tick.mjs` (lê watch + job observado,
insere ≤1 narração, PATCH fase/cursores, log); skill `autonomous-watch-tick`; poller
`scripts/poll-autonomous-watches.sh` (`claim_autonomous_watch`, lock mkdir, cron 1/min ~90s);
`scripts/screenshot-page.cjs` (Playwright, **SSRF-guard https + `*.example.com`**, bloqueia IP/loopback/
credenciais); `scripts/send-email.cjs` (Resend, best-effort → log). Web: `lib/nexus/autonomous-mode.ts`
(`startWatch` com allowlist de `target_kind`/charset; `listNarrations`), `review-frame.ts`
(`buildReviewFrame`/`isScreenshotableUrl` puros; fatos por allowlist — sem PII) e `live-review.ts`
(`reviewOpinion` pura por injeção, fallback determinístico). Rotas `POST /api/nexus/autonomous/start`
+ `GET /api/nexus/autonomous/narrations`; `components/nexus/useNarrations.ts` (poll + fala) no
`NexusWidget`. `@template/lp-render` virou dep do `web` (+ `transpilePackages` no next.config).
**Validado:** lint/typecheck (raiz+web), `next build` verde (9 rotas — `/landing-pages/[id]` novo),
**82 testes** (+22: watch-phases, landing-edit, nexus-autonomous). **Live (remoto):** EDIT de
`landing_page_sections` (headline→NOVO, version 2); publish enfileirado + 2º barrado (dedup índice
parcial); o **tick real** avançou `watching→watching`(narra 1ª vez)→idempotente→`reviewing`(completed)→
`notifying`(opinião)→`done`(system) = **4 narrações** (status,status,opinion,system), `done` é no-op;
notificação log-only (sem Resend); cleanup cascade.
> ⚠️ **Fora do gate de código (operação):** Playwright real + bucket `nexus-review` para screenshots;
> chaves Resend (`RESEND_API_KEY`/`AUTONOMOUS_*`) p/ email; deploy real do poller no Fly (cron já no
> crontab). A **opinião com visão por LLM** é ponto de extensão (injeção em `reviewOpinion`), adiada por
> falta de créditos de API — o caminho determinístico cobre o aceite.

### ✅ Onda 11 (hardening, observabilidade & CI/CD) — concluída (`wave/11-hardening-cicd`)
**Proteção de endpoints (ADR-0022):** `web/lib/ratelimit.ts` generalizado — `checkRateLimit(bucket,
ip,limit,window)` (sliding window Upstash, **fail-open só no rate limit**) + helpers
`checkLoginRateLimit`/`checkApiRateLimit`; aplicado às rotas de mutação/custo (Nexus chat/confirm 20·
stt 20·tts 30, editor edit/publish 60, autônomo start 20). **Observabilidade:**
`web/lib/observability/logger.ts` — logger JSON **NO-PII** (`redactString` mascara e-mail/dígitos
longos; `redact` zera valores de chaves `secret/token/password/...`; profundidade/limite de array) +
`resolveRequestId` (reusa `x-request-id` só se passar no charset, senão UUID). Middleware Hono injeta o
correlation id e devolve em `X-Request-Id`. **Erro global:** `app.onError` loga server-side e responde
`{error:'internal_error',request_id}` (sem stack/PII); `app.notFound`; `GET /api/health` público
(liveness). Next error boundaries `app/{error,global-error,not-found}.tsx`. `NEXUS_REVIEW_MODEL` entrou
no schema lazy de env. **CI/CD (ADR-0023):** `.github/workflows/ci.yml` (npm ci → lint → typecheck →
test:coverage → web lint/typecheck/build → **gitleaks**), `deploy.yml` (Vercel + Fly, **gated por
secrets**, auto-skip sem token, dispara via `workflow_run` após CI), `.gitleaks.toml` (allowlist do
`.env.example`/placeholders), `web/vercel.json` (cron de health). **Coverage** v8 (`vitest.config.ts`)
escopado às libs puras (scripts/lib, lp-render/src, nexus puros, observability) com threshold
**80/80/80/70** — real **95.6% stmts / 97.2% lines / 94.1% fns / 85.4% branches**. Spec
`hardening-observability-cicd` + ADR-0022/0023 + threat models STRIDE `web-dashboard` e `flyio-runner`
(preenchem os gaps do SPEC §13). Bloco ESLint `.cjs` (commonjs) reaproveitado.
**Validado:** lint/typecheck (raiz + `web`), `next build` verde (9 rotas), **87 testes** (+5:
observability) + coverage acima do threshold. **Smoke test HTTP** contra o build (`next start`):
`/api/health` → 200 `{ok,ts}` com `X-Request-Id`; header `x-request-id` de entrada **reusado** quando
válido; rota `/api/*` desconhecida/sem sessão → **401 sanitizado** (gate do middleware, sem stack);
CSP/HSTS/X-Frame-Options/X-Content-Type-Options presentes.
> ⚠️ **Fora do gate de código (operação):** marcar o `CI` como *required check* na branch protection do
> `main`; adicionar os secrets `VERCEL_*`/`FLY_API_TOKEN` no GitHub p/ ligar o `deploy.yml` (sem eles os
> jobs se auto-pulam); `GITLEAKS_LICENSE` se a org exigir. Rate limit real depende do Upstash
> configurado (sem ele, fail-open com log — a auth/validação seguem barrando).

---

## 9. Integrações de ambiente & segundo cérebro (pós-Onda 0)

### Supabase MCP (dev/interativo)
- Adicionado em scope `project`: `.mcp.json` → servidor `supabase` HTTP
  (`https://mcp.supabase.com/mcp?project_ref=lhkbddcaujjbamikrefj`). Conteúdo **não-segredo**.
- **Autenticado** (OAuth via `/mcp`); `claude mcp list` → `supabase ... ✔ Connected`.
- ⚠️ **Tools só carregam ao reiniciar a sessão** do Claude Code — fazer isso antes de usar na Onda 1.
- Fronteira (reforço do gotcha §7): MCP é **só dev/interativo**; runner headless **nunca** usa MCP,
  só REST + `SUPABASE_SECRET_KEY`.
- Procedimento reproduzível documentado em `docs/how-to/configurar-ambiente-de-dev.md`.

### Segundo cérebro (Obsidian "Nexus.AI") — externo ao repo
- Nota do projeto: `02_Projetos/Agencia_Trafego_IA.md`; canvas: `03_Workflows/Agencia_Trafego_IA.canvas`
  (7 nós / 10 arestas mapeando os 3 planos + banco-hub + externos).
- Registrado nos hubs: `02_Projetos/00_Mapa_Mestre.md` (seção *Projetos Ativos*) e
  `00_Engine_Claude/index_vault.md` (seção *Projetos Ativos*).
- Grafo RAG sincronizado via graphify: **1426 nós / 1353 arestas / 149 comunidades**
  (evolução em 2026-06-24: 1422/1349/148 → sync Onda 5 1423/1350/148 → append Onda 9 1424/1351/151 →
  append Onda 11 1425/1352/151 → append deploy de produção 1426/1353/149).

### Insights de ambiente (p/ próximas sessões)
- **Vault real:** `C:\Users\cerqu\Documents\Obsidian\Nexus.AI` (o CLAUDE.md global cita "Obsidian  work",
  desatualizado).
- **graphify** roda **só** no Python do sistema `C:\Python313\python.exe` (user site-packages), **não**
  no `venv/` do projeto. Comando, a partir da raiz do vault:
  `C:\Python313\python.exe -m graphify update . --force`.
- O **Obsidian MCP** devolve `\uXXXX` ao *ler* arquivos, mas eles estão em **UTF-8 nativo** — não
  confundir com violação da Regra de Ouro do vault (proibido `\uXXXX` em Markdown).

---

## 10. Log de mudanças deste arquivo

- **2026-06-21** — Criado ao fim da Onda 0. Registrado estado, decisões da Onda 0, gaps de CLI,
  e o bug do `DATABASE_URL` no `.env.local`.
- **2026-06-21 (pré-Onda 1)** — Supabase MCP adicionado (`.mcp.json`, scope project) + autenticado;
  `DATABASE_URL` corrigido (pooler); projeto documentado no segundo cérebro (nota + canvas + hubs) e
  grafo RAG atualizado; `agent-skills` adiados; criado `docs/how-to/configurar-ambiente-de-dev.md`.
- **2026-06-21 (Onda 1)** — Supabase CLI instalado (v2.107.0); escritas 6 migrations do schema §6
  (20 tabelas, RLS 20/20, RPCs de claim, buckets, seed); spec de persistência + ADRs 0002/0003/0009/0016;
  `supabase init` + `db reset` validados localmente (Docker); todos os critérios de aceite verdes.
- **2026-06-21 (Onda 1 — sync remoto)** — `supabase db push --db-url "$DATABASE_URL"` aplicou as 6
  migrations ao projeto hospedado `lhkbddcaujjbamikrefj` (remoto estava vazio: 0 tabelas/0 migrations).
  Verificado via MCP Supabase: 20 tabelas, RLS 20/20, 0 policies, seed presente, RPC `anon`=deny /
  `service_role`=allow, 4 buckets; `get_advisors(security)`=20 INFO esperados (deny-by-default).
  `CLAUDE_API_KEY`/`OPENAI_API_KEY` agora preenchidos → Onda 2 desbloqueada.
- **2026-06-21 (housekeeping)** — `.claude/settings.json` (projeto) com permissões; `.gitignore`
  passou a ignorar `graphify-out/`. Commits `798a6a5` (docs sync) e `aa6258e` (config).
- **2026-06-21 (Onda 2 — construída)** — briefs + 3 subagents + 4 skills + scripts de runtime
  (REST/imagem/persistência) + spec + ADRs 0007/0014; bloco ESLint p/ `.mjs`. lint/typecheck/test
  verdes (1º teste unit: `budget.mjs`); REST validado live contra o remoto. **Aceite live e commit
  da onda pendentes** do connector `mcp-meta-ads`.
- **2026-06-23 (retomada — batch {3,6,8})** — sessão anterior criou branches/worktree p/ rodar 3
  agentes em paralelo mas foi cortada pelo limite **antes de qualquer commit**: branches `wave/3-runner`
  e `wave/6-dashboard` estavam vazias (== master), `wave/8` nunca existiu. Worktree órfã
  (`agent-a02dfec96a5e5a66b`) removida. Decisão: **reconstruir inline, sequencial 3→6→8**.
- **2026-06-23 (Onda 3)** — runner Fly.io: Dockerfile/fly.toml/crontab + scripts (poll/run/emit/lib) +
  hook + spec + ADR-0001. Validação live do contrato da fila passou. Commit `d64173c`, merge ff em master.
- **2026-06-23 (Onda 6)** — dashboard `web/` Next.js 15 + auth (middleware/JWT/CSP, services
  server-side, Hono, Upstash) + ADR-0005/0006 + spec. lint/typecheck/build verdes; mecânicas
  validadas live (seed + auth). Raiz ignora `web/**`. Commit `7d9ffe3`, merge ff em master.
- **2026-06-23 (Onda 8)** — `@template/lp-render` (17 seções + serializer round-trip + libs) +
  `_template` static-export + 2 subagents + 2 skills + scripts + ADR-0012/0013/0015/0017 + spec.
  lint/typecheck/test verdes; `next build` do template verde; chain persist→serialize validada live.
  Commit `074603e`, merge ff em master. **Batch {3,6,8} concluído.**
- **2026-06-23 (retomada — Onda 4)** — análise de funil + resumo diário: libs puras
  (`funnel.mjs`/`daily-summary.mjs`/`verdict.mjs`) + `persist-analysis.mjs`/`persist-daily-summary.mjs`
  + 2 skills read-only + 2 crons + ADR-0004/0024/0025 + spec `meta-ads-funnel-analytics`.
  lint/typecheck/test verdes (22; +10). Validação live do caminho de escrita (7 funnel_events/entidade,
  CVR conferido, cascade limpo). Aceite Meta live pendente do connector. `wave/4-analytics` → merge ff
  em master. Antes: confirmado que não havia lanes paralelas 4/7/10 prontas (premissa não se sustentou).
- **2026-06-23 (retomada — Onda 10)** — Worker de tracking `worker/track/` (`POST /e`): event.ts
  (NO-PII por allowlist) + cors.ts (sufixo) + ratelimit.ts (KV janela fixa) + sinks.ts (D1 + espelho
  Supabase) + fanout.ts (stub) + types.ts (shims CF) + wrangler.toml + schema.sql. Spec
  `tracking-server-side` + ADR-0021 + threat model STRIDE. lint/typecheck/test verdes (35; +13).
  Validação live do espelho lp_events (idempotência por event_id, NO-PII). `wave/10-tracking` → merge
  ff em master. Deploy Cloudflare pendente (operação).
- **2026-06-23 (retomada — Onda 7)** — assistente Nexus: `web/lib/nexus/*` (allowlist intent→slug,
  token de confirmação assinado, prompt anti-injection, Messages API via fetch, tools leitura/propose,
  loop puro por injeção, memory, stt/tts opcionais) + `components/nexus/*` (widget/useVoice/VAD/
  visualizer) + endpoints Hono `/api/nexus/*` + ADR-0018 + spec nexus-voice-assistant + `getNexusEnv`.
  NEXUS_MODEL default sonnet-4-6 (SPEC §10). lint/typecheck/build verdes (raiz + web); testes 47 (+9).
  Live: confirm→agent_jobs→claim. Aceite LLM **mockado por stubs** (sem créditos de API). Loop
  extraído p/ `loop.ts` (testável sem server-only). `wave/7-nexus` → merge ff em master.
  **Batch {4,10,7} concluído.**
- **2026-06-23 (Onda 5 — ativação + vendas)** — connector `mcp-meta-ads` confirmado live. Libs puras
  `activation.mjs` (guard preflight, aborta na dúvida) + `top-creatives.mjs` (reuso por compras);
  scripts `activate-campaign.mjs` (preflight/commit) / `select-top-creatives.mjs` /
  `persist-sales-campaign.mjs`; `updateRows()` no cliente REST; allowlist do Nexus +
  `activate`/`create_sales` (alvo via token assinado). ADR-0026 + spec. Testes 60 (+13).
  Validação live do caminho de escrita (GO→ACTIVE+log; NO-GO exit 2; sales OUTCOME_SALES PAUSED
  reusando vencedor; cleanup). Mutação real na Meta pendente de cliente real. `wave/5-activation-sales`.
- **2026-06-24 (sync Onda 5 + Onda 9)** — finalizado o sync da Onda 5 ao Obsidian (a nota já tinha a
  seção; **graphify atualizado 1422→1423/1349→1350/148**). Depois **Onda 9 (editor de LP + modo autônomo)**
  inline: núcleo puro `lp-render/edit.ts` (validação por seção) + `update()` REST + service/aplicação/
  rotas Hono + UI `LandingEditor` + página `[id]`; máquina de fases pura `watch-phases.mjs` + tick +
  skill `autonomous-watch-tick` + poller + `screenshot-page.cjs` (SSRF-guard) + `send-email.cjs` +
  web `nexus/{autonomous-mode,review-frame,live-review}` + rotas autônomo + `useNarrations`. ADR-0019/0020
  + SPEC-012/013/014 + 2 threat models. lint/typecheck/build/82 testes verdes; validação live (edit
  section v2, publish dedup, tick watching→done com 4 narrações idempotentes, cleanup).
  `wave/9-editor-autonomous` → merge em main. **Resta: Onda 11 (CI/CD).**
- **2026-06-24 (Onda 11 — hardening/observabilidade/CI-CD)** — rate limit generalizado por bucket
  (`checkRateLimit`/`checkApiRateLimit`, fail-open só no rate limit) nas rotas de mutação/custo; logger
  estruturado NO-PII (`redact`/`resolveRequestId`) + correlation id (`X-Request-Id`) no middleware Hono;
  `app.onError`/`app.notFound` (resposta sanitizada) + error boundaries do Next + `GET /api/health`;
  CI `ci.yml` (lint+typecheck+test:coverage+web build+gitleaks) + `deploy.yml` (Vercel+Fly gated) +
  `.gitleaks.toml` + `web/vercel.json`; coverage v8 escopado às libs puras (threshold 80/70, real 95-97%);
  `NEXUS_REVIEW_MODEL` no env. ADR-0022/0023 + spec hardening + threat models web-dashboard/flyio-runner.
  87 testes (+5) + coverage + build verdes; smoke test HTTP (health/X-Request-Id/401 sanitizado/headers).
  `wave/11-hardening-cicd` → merge em main. **As 12 ondas (0-11) estão concluídas.**
- **2026-06-24 (pós-ondas — 1º deploy de produção do dashboard na Vercel)** — operação (não onda). Deploy
  real e funcional em `agencia-24.vercel.app`. Corrigidos 3 bugs de prod: tela preta (`/login` estático →
  CSP por nonce bloqueava a hidratação → `force-dynamic` em `web/app/login/page.tsx`); `DASHBOARD_PASSWORD`
  gravado como texto puro em vez do **hash SHA-256** (login 401 → regravado); env de prod incompleta (faltava
  Supabase → `getEnv()` lançava → 500 → subi o conjunto que o `web/` lê, sem Turnstile nem segredos do
  runner/Worker). Cron `web/vercel.json` `0 * * * *`→`0 0 * * *` (limite do plano Hobby). E2E em prod verde
  (login 200+cookie, 401 errado, `/api/me` authed, home dinâmica). ⚠️ `login/page.tsx`+`vercel.json` em prod
  mas **não commitados**; rotacionar `DASHBOARD_PASSWORD`/`AUTH_SECRET`. Docs sincronizados (NOTES + Obsidian
  + graphify).
