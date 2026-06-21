# How-to — Configurar o ambiente de desenvolvimento local

Receita para deixar uma máquina pronta para desenvolver e operar este repositório
(agência de tráfego Meta Ads). Cobre pré-requisitos, segredos, Supabase CLI e o Supabase MCP.
**Não cobre** deploy (Vercel/Fly/Cloudflare) — isso vive nas Ondas 3/6/8/10.

## Pré-requisitos

- **Node ≥ 22** e **npm** (monorepo npm workspaces).
- **Docker** — necessário para o stack local do Supabase (`supabase db reset`).
- **git** com fim de linha **LF** (já forçado por `.gitattributes`; não reverter — o runner é Linux).
- (Opcional, por onda) `flyctl` (Onda 3), `wrangler` (Ondas 8/10).

## 1. Dependências do repositório

```bash
npm install
npm run lint && npm run typecheck && npm test   # devem passar (sem testes ainda)
```

## 2. Segredos (`.env.local`)

- Copie `.env.example` para `.env.local` e preencha os valores. **`.env.local` é gitignored** —
  nunca versione segredos.
- `NEXT_PUBLIC_*` vão ao browser: **nunca** coloque segredo aí.
- `DATABASE_URL` é a **connection string Postgres** (não a URL do projeto). Pegue em
  **Supabase → Project Settings → Database → Connection string (URI)**; prefira o **pooler**
  (`...pooler.supabase.com`). Migrations funcionam pela porta de sessão (5432).
- **Meta Ads não tem token em env** — a autenticação é via MCP `mcp-meta-ads`.

## 3. Supabase CLI

```bash
npm i -g supabase          # ou scoop / binário oficial
supabase --version
```

Stack local (recomendado para dev/testes; usa Docker):

```bash
supabase init
supabase db reset          # aplica todas as migrations + seed
```

> A camada de dados (migrations, RLS, RPCs, buckets, seed `cliente-exemplo`) é construída na **Onda 1**.

## 4. Supabase MCP (apenas dev/interativo)

O servidor MCP do Supabase dá ao Claude Code (sessão interativa) ferramentas para inspecionar o
schema e validar migrations. Já está declarado em `.mcp.json` (scope `project`, versionado):

```bash
# Adicionar (já feito — aqui só como referência):
claude mcp add --scope project --transport http supabase \
  "https://mcp.supabase.com/mcp?project_ref=<PROJECT_REF>"

# Autenticar (OAuth no navegador — interativo):
#   no Claude Code, digite:  /mcp   → selecione "supabase" → Authenticate
claude mcp list            # deve mostrar:  supabase ... ✔ Connected
```

⚠️ **Reinicie a sessão do Claude Code** após autenticar — as ferramentas do MCP só entram no
registro de tools na inicialização da sessão.

> **Fronteira de segurança (não violar):** o Supabase MCP é **só para a sessão interativa de dev**.
> Os **skills headless do runner nunca usam o MCP** — eles persistem via **REST + `SUPABASE_SECRET_KEY`**.
> Ver `CLAUDE.md` (gotchas) e `.claude/rules/security.md`.

## Verificação

- `npm run lint && npm run typecheck && npm test` verdes.
- `supabase db reset` aplica limpo (após a Onda 1).
- `claude mcp list` mostra `supabase ... ✔ Connected`.
