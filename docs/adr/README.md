# Architecture Decision Records (ADR)

Decisões estruturais no formato Nygard — uma por arquivo, `NNNN-titulo-kebab.md`.
Use `../templates/adr-template.md` ao criar um novo. ADRs são imutáveis: para reverter,
crie um novo ADR que substitui o anterior (atualize o Status do antigo).

## Índice (planejado por onda — ver SPEC-000 §13)

| ADR | Tema | Onda |
|---|---|---|
| 0001 | Runner Fly.io com supercronic | 3 |
| 0002 | Schema de persistência (Supabase) | 1 |
| 0003 | Bucket público de ingest da Meta | 1 |
| 0004 | Schema de análise | 1/4 |
| 0005 | Dashboard no Vercel | 6 |
| 0006 | Auth do dashboard | 6 |
| 0009 | Fila `agent_jobs` por polling | 1/3 |
| 0012 | Landing pages no Cloudflare Pages | 8 |
| 0013 | Design system da LP | 8 |
| 0014 | Catálogo de produtos como arquivos | 2 |
| 0015 | LP editável no Supabase | 8 |
| 0016 | Tabela `products` | 1 |
| 0017 | Pacote `@template/lp-render` | 8 |
| 0018 | Assistente de voz Nexus | 7 |
| 0019 | Modo autônomo do Nexus | 9 |
| 0020 | Live review | 9 |
| 0021 | Tracking server-side | 10 |
| 0022 | Observabilidade + erro global + proteção de endpoints | 11 |
| 0023 | CI/CD com GitHub Actions | 11 |
| 0024 | Análise diária de todas as campanhas | 4 |
| 0025 | Funil de conversão | 4 |

(Os números seguem o SPEC; preencha cada arquivo quando a onda correspondente for executada.)
