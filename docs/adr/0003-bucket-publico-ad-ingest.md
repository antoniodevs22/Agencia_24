# ADR-0003 — Bucket público `ad-ingest` para imagens de criativo

- **Status:** Aceito
- **Data:** 2026-06-21
- **Onda:** 1

## Contexto

Ao criar um criativo na Meta, a imagem pode ser enviada inline em `link_data.picture` como **URL**.
A Meta **busca essa URL do seu lado**, a partir da infraestrutura dela — portanto a URL precisa ser
**publicamente acessível**, sem autenticação. Imagens geradas (gpt-image) vivem no nosso Storage.

## Decisão

Vamos manter um bucket de Storage **`ad-ingest` público** dedicado exclusivamente a servir as
imagens de criativo para a Meta buscar. Os criativos "de trabalho" e prints de review ficam em
buckets **privados** (`creatives`, `nexus-review`); apenas a cópia que a Meta precisa ler por URL
vai para `ad-ingest`. Assets de landing page ficam em `landing-assets` (público, servido ao browser
do visitante).

## Consequências

- **Mais fácil:** criação de criativo via MCP da Meta funciona com uma URL simples; sem proxy
  assinado nem pré-signed URLs com TTL para a Meta resolver.
- **Mais difícil:** qualquer um com a URL vê a imagem. Mitigação: o bucket contém **apenas** imagens
  de anúncio (que serão públicas no anúncio de qualquer modo) — **nada sensível, nada de PII**;
  nomes de objeto não são adivinháveis (derivados de id/hash).
- **Risco:** uso indevido como CDN genérica. Mitigação: escopo do bucket restrito a ingest de
  criativo; o pipeline só escreve a imagem do anúncio ali.

## Alternativas consideradas

- **Pré-signed URL temporária** — a Meta pode buscar a imagem após a expiração (reprocessamento,
  re-render do criativo), quebrando o anúncio. Público é mais previsível para esse uso.
- **Servir via Worker/proxy autenticado** — a Meta não autentica; teria de ser aberto de fato,
  reduzindo ao mesmo resultado com mais peças móveis.
