# ADR-0017 — Pacote compartilhado `@template/lp-render`

- **Status:** Aceito
- **Data:** 2026-06-23
- **Onda:** 8

## Contexto

Três consumidores precisam concordar sobre o que é uma landing page: a **skill de criação** (monta o
ContentDoc), o **serializer do publish** (banco → arquivos) e o **template static-export** (render).
Sem um contrato compartilhado, os três divergem (tipos, nomes de seção, formato de saída).

## Decisão

**Um pacote único `@template/lp-render`** (`packages/lp-render`) é a fonte da verdade do modelo de
landing page:

- **Tipos:** `ContentDoc`, `Settings`, `Theme`, `Section`, `SerializedLandingPage`, `ContentSpec`.
- **Catálogo:** `SECTIONS` (as 17 seções e seus campos por tipo) + `defaultContentDoc()` (ADR-0013).
- **Serializer:** `serializeContentDoc` (ContentDoc → `messages/pt.json` + `content-spec.json` +
  `theme.css`) e `deserializeLandingPage` (inverso) — **round-trip lossless testado** (Vitest).
- **Libs sem PII:** `utm`, `consent` (cookie `lp_*`), `checkout`, `affiliate`.

Contratos:
- **Zero dependência de runtime** (só Node/TS) — roda com `tsx` no runner sem `npm install` do
  pacote; o serializer é importado por caminho relativo no headless.
- O **template não importa o pacote em runtime**: consome os arquivos gerados (desacoplamento de
  build). Validação por Zod por seção entra na Onda 9 (editor), construída sobre estes tipos.

## Consequências

- **Mais fácil:** um só lugar define seções/serialização; mudar o catálogo propaga por tipos; o
  round-trip testado evita regressão silenciosa banco↔arquivos.
- **Mais difícil:** é uma fronteira a respeitar (não duplicar tipos no template/skill); o template
  mantém um tipo local mínimo só para ler os arquivos.
- **Risco:** drift entre o tipo local do template e o `ContentSpec` do pacote. Mitigação: formato
  estável e simples (chaves `tipo.posicao.campo`), coberto pelo teste de round-trip.

## Alternativas consideradas

- **Tipos duplicados em cada consumidor:** divergência garantida no tempo.
- **Pacote publicado em npm:** desnecessário num monorepo; workspace local basta e roda com `tsx`.
