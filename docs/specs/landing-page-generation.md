# Spec — Geração e publicação de landing pages (SPEC-011)

> **Onda 8.** Fonte do *o quê*: SPEC-000 §8 (Onda 8) e §10. Decisões: ADR-0012 (Cloudflare Pages),
> ADR-0013 (design system), ADR-0015 (conteúdo no Supabase), ADR-0017 (`@template/lp-render`).

## Objetivo

Gerar uma landing page de alta conversão por produto e publicá-la em preview
(`<subdomain>.example.com`), com o **conteúdo no banco** e o **render estático no Cloudflare Pages**.

## Componentes

| Componente | Papel |
|---|---|
| `packages/lp-render` (`@template/lp-render`) | Tipos ContentDoc/Theme/Settings, 17 seções, serializer (round-trip) e libs utm/consent/checkout/affiliate. |
| `landing-pages/_template` | Next.js static export; lê `content/*` (gerados) e renderiza. |
| subagent `landing-page-architect` | Escolhe seções + config (estrutura), sem texto. |
| subagent `lp-copywriter` | Preenche os textos de cada seção → ContentDoc. |
| skill `create-landing-page-cliente-exemplo` | Orquestra → grava rascunho (noindex) + enfileira publish. |
| skill `publish-landing-page-cliente-exemplo` | Serializa do banco → build → deploy → status. |
| `scripts/persist-landing-page.mjs` | Upsert `landing_pages`/`landing_page_sections` + enqueue (REST). |
| `scripts/serialize-landing-page.ts` (tsx) | Banco → `content-spec.json`/`messages/pt.json`/`theme.css`. |
| `scripts/publish-landing-page.sh` | Cópia isolada → serialize → `next build` → `wrangler deploy`. |
| `scripts/update-landing-status.mjs` | Patcha `landing_pages.status` (deployed/failed). |

## Fluxo (criar → publicar)

```
create-landing-page:  brief → architect → copywriter → ContentDoc
                      → persist-landing-page.mjs (rascunho noindex + sections + enqueue landing_publish)
runner (Onda 3):      claim do job landing_publish → publish-landing-page:
                      serialize-landing-page.ts (banco→arquivos) → next build (cópia mktemp)
                      → wrangler pages deploy → update-landing-status.mjs (deployed)
```

## Contratos

- **Conteúdo no banco** (ADR-0015): `landing_pages.settings/theme` + `landing_page_sections.fields`.
  Rascunho nasce `noindex=true`; **go-live indexável é manual**.
- **Serializa do banco**, nunca de arquivos soltos; o template não importa o pacote em runtime.
- **Build fora do monorepo** (`mktemp`) — instalar dentro injeta dep `file:../..`.
- Persistência **via REST + `SUPABASE_SECRET_KEY`**; idempotência por upsert (`subdomain`,
  `(landing_page_id,type)`) e dedup do job por índice único parcial `(landing_page_id, kind)`.
- **Sem PII**; cookies/storage com prefixo neutro `lp_*` (lib `consent`).
- Dinheiro em **centavos inteiros** (`settings.priceCents`).

## Critérios de aceite (Onda 8)

1. `npm run lint` + `typecheck` + `test` verdes (round-trip do serializer entre os testes).
2. `cd landing-pages/_template && next build` **verde** (static export → `out/`).
3. `create-landing-page` grava rascunho `noindex=true` + job `landing_publish` (REST live).
4. `serialize-landing-page` reconstrói o ContentDoc do banco e gera os 3 artefatos.

> **Fora do gate de código:** deploy real no Cloudflare Pages (precisa `CLOUDFLARE_API_TOKEN`/
> `wrangler`, ainda não providos — NOTES §5/§6) — passo de operação.
