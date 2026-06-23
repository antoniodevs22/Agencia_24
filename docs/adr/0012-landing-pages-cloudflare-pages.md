# ADR-0012 — Landing pages como static export no Cloudflare Pages

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 8

## Contexto

A agência gera e publica landing pages de venda por produto. Requisitos: rápidas (Core Web Vitals),
baratas em escala, isoláveis por subdomínio (`<subdomain>.example.com`), e publicáveis pelo runner
headless sem servidor dedicado. O preview não pode ser indexado por engano.

## Decisão

**Cada landing page é um static export do Next.js** (`output: 'export'`) servido pelo **Cloudflare
Pages**. O template (`landing-pages/_template`) é clonado por LP e preenchido com os arquivos
gerados do banco (ADR-0015/0017); o `next build` produz `out/` (HTML/CSS/JS estáticos); o deploy é
`wrangler pages deploy out`.

- **Preview = `noindex`** (a flag vem do `content-spec` do banco; o `<head>` recebe
  `robots: noindex`). **Go-live (indexável) é passo manual** — nunca automático.
- **Build isolado:** o publish copia o `_template` para um diretório **fora do monorepo** (`mktemp`)
  antes de instalar/buildar — instalar dentro do repo faz o npm injetar uma dep `file:../..`.
- Domínio por subdomínio; SSL gerenciado pelo Cloudflare.

## Consequências

- **Mais fácil:** custo ~zero por página, CDN global, sem superfície de servidor para manter;
  rollback é re-deploy de uma versão anterior.
- **Mais difícil:** conteúdo dinâmico (ex.: contador real-time) precisa de JS client-side + o Worker
  de tracking (Onda 10); o static export não roda Server Components em runtime.
- **Risco:** publicar com `noindex=false` cedo demais. Mitigação: preview sempre noindex; go-live é
  ação humana explícita.

## Alternativas consideradas

- **Vercel por LP:** ótimo DX, mas custo/limite por projeto não escala para N landing pages; o
  dashboard já é a conta Vercel.
- **SSR sempre-on:** desnecessário para páginas de venda majoritariamente estáticas; mais custo.
- **HTML manual sem framework:** perderia o design system tipado e o pipeline de serialização.
