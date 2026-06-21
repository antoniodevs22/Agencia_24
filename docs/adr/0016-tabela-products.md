# ADR-0016 — Tabela `products` (catálogo persistido por cliente)

- **Status:** Aceito
- **Data:** 2026-06-21
- **Onda:** 1

## Contexto

Cada cliente tem um ou mais produtos (curso, workshop, oferta) que originam campanhas e landing
pages. O **brief** de produto é autorado como arquivo em
`.claude/materiais-das-empresas/<cliente>/produtos/<slug>.json` (catálogo como arquivos — ADR-0014).
Mas as skills, o dashboard e as landing pages precisam referenciar o produto por **id estável**,
relacioná-lo a `landing_pages`, e versionar metadados operacionais (subdomínio default, status).

## Decisão

Vamos persistir uma tabela **`products`** ligada a `clients` (`client_id + slug` único), com
`brief_path` (ponteiro para o arquivo-fonte), `brief jsonb` (snapshot do brief no banco),
`default_subdomain` e `status`. As `landing_pages` referenciam `products` por FK. O arquivo
permanece a fonte de autoria; a linha em `products` é a projeção operacional consultável e
relacionável.

## Consequências

- **Mais fácil:** joins (`products → landing_pages`), FKs com integridade referencial, e consulta
  pelo dashboard sem ler o filesystem do runner.
- **Mais difícil:** há duas representações (arquivo + linha) que precisam ser reconciliadas. Mitigação:
  `brief_path` aponta para a origem e `brief jsonb` guarda o snapshot; a skill de ingest sincroniza
  arquivo → linha de forma idempotente (por `client_id + slug`).
- **Risco:** divergência arquivo/linha. Mitigação: o arquivo é sempre a fonte da verdade de autoria;
  a linha é regenerável a partir dele.

## Alternativas consideradas

- **Só arquivos, sem tabela** — impede FK de `landing_pages` e força o dashboard a ler o filesystem
  do runner (que ele não acessa). Descartado.
- **Só tabela, sem arquivo** — perde o fluxo de autoria versionável em `materiais-das-empresas/` e o
  controle de versão do brief no git. Descartado.
