---
name: publish-landing-page-cliente-exemplo
description: Publica uma landing page do cliente-exemplo — serializa o rascunho do Supabase, builda o template static-export e faz deploy no Cloudflare Pages (preview). Use para o job landing_publish.
---

# publish-landing-page-cliente-exemplo

Skill headless (job `landing_publish`) que pega o **rascunho no Supabase**, gera os arquivos do
template (serializer + `@template/lp-render`), **builda** o static export e faz **deploy no
Cloudflare Pages** como preview (`<subdomain>.example.com`). Atualiza o status no banco. Sem
`AskUserQuestion` (`--dangerously-skip-permissions`).

## Invariantes (não negociáveis)

- Serializa **do banco** (não confia em arquivos soltos): `landing_pages` + `landing_page_sections`.
- O build roda numa **cópia do `_template` FORA do monorepo** (`mktemp`) — instalar dentro do repo
  injeta uma dep `file:../..` indevida.
- Preview nasce **noindex** (a flag está no `content-spec` vindo do banco); go-live é manual.
- Persistência de status **via REST** (`scripts/update-landing-status.mjs`), nunca via MCP.
- Idempotente: re-rodar reserializa e re-deploya o mesmo `subdomain`.

## Pré-requisitos de ambiente

- `tsx`, `wrangler`, Node 22 (já na imagem do runner — ADR-0001).
- `CLOUDFLARE_API_TOKEN` + `CLOUDFLARE_ACCOUNT_ID` no ambiente (deploy). Sem eles, **pare** após o
  build local e reporte: o deploy real exige o token (passo de operação).

## Fluxo

1. **Args do job.** `subdomain` vem de `agent_jobs.args.subdomain`. Descubra o nome do projeto
   Cloudflare (`landing_pages.cloudflare_project_id`, ou convenção `lp-<subdomain>`).

2. **Marque building (opcional).**

   ```bash
   node --env-file=.env.local scripts/update-landing-status.mjs --subdomain <sub> --status building
   ```

3. **Serializa + builda + deploya** (cópia isolada, serializer do banco, `next build`, wrangler):

   ```bash
   scripts/publish-landing-page.sh <subdomain> <cloudflare-project-name>
   ```

   (O script faz: cópia do `_template` em `mktemp` → `tsx scripts/serialize-landing-page.ts
   --subdomain <sub> --out <build>` → `npm install` → `next build` → `wrangler pages deploy out`.)

4. **Atualize o status** com a URL publicada:

   ```bash
   node --env-file=.env.local scripts/update-landing-status.mjs --subdomain <sub> --status deployed --url https://<sub>.example.com
   ```

   Em falha, marque `--status failed` e reporte o erro (não deixe `building` preso).

## Saída

Reporte: `subdomain`, URL de preview, status final (`deployed`/`failed`) e que o go-live indexável
permanece **manual**. Confirme que o deploy respondeu 200 em preview (quando o token Cloudflare
existir; senão, reporte que parou após o `next build` local verde).
